import { OutboxQueueService } from './outbox-queue.service';
import { API_OUTBOX_TOPICS, OutboxStatus } from './queue.constants';

describe('OutboxQueueService - Durable Queuing, Retries, DLQ & Webhook Recovery', () => {
  let mockPrisma: any;
  let queue: OutboxQueueService;

  beforeEach(() => {
    mockPrisma = {
      outboxEvent: {
        findMany: jest.fn().mockResolvedValue([]),
        findUnique: jest.fn(),
        create: jest.fn().mockImplementation((args) =>
          Promise.resolve({ id: 'evt-1', ...args.data, createdAt: new Date() }),
        ),
        update: jest.fn().mockImplementation((args) =>
          Promise.resolve({ id: args.where.id, ...args.data }),
        ),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
        count: jest.fn().mockResolvedValue(0),
      },
      webhookEvent: {
        findMany: jest.fn().mockResolvedValue([]),
        update: jest.fn().mockResolvedValue({}),
        count: jest.fn().mockResolvedValue(0),
      },
      auditEvent: {
        create: jest.fn().mockResolvedValue({ id: 'audit-1' }),
      },
    };
    queue = new OutboxQueueService(mockPrisma);
  });

  it('deduplicates active jobs sharing the same idempotencyKey', async () => {
    mockPrisma.outboxEvent.findMany.mockResolvedValueOnce([
      {
        id: 'existing-evt-99',
        topic: API_OUTBOX_TOPICS.NBFC_INCRED_SUBMIT,
        status: OutboxStatus.PENDING,
        retryCount: 0,
        payloadJson: JSON.stringify({
          data: { applicationId: 'app-1' },
          idempotencyKey: 'incred-submit:app-1',
        }),
      },
    ]);

    const res = await queue.enqueue(
      API_OUTBOX_TOPICS.NBFC_INCRED_SUBMIT,
      { applicationId: 'app-1' },
      { idempotencyKey: 'incred-submit:app-1' },
    );

    expect(res.deduplicated).toBe(true);
    expect(res.eventId).toBe('existing-evt-99');
    expect(mockPrisma.outboxEvent.create).not.toHaveBeenCalled();
  });

  it('claims job, executes handler, strips sanitizeOnCompleteFields, and marks PUBLISHED', async () => {
    const handler = jest.fn().mockResolvedValue(undefined);
    queue.registerHandler(API_OUTBOX_TOPICS.NBFC_INCRED_SUBMIT, handler);

    const payloadJson = JSON.stringify({
      data: { applicationId: 'app-1', encryptedPan: 'iv:tag:secret' },
      idempotencyKey: 'incred-submit:app-1',
      sanitizeOnCompleteFields: ['encryptedPan'],
    });

    mockPrisma.outboxEvent.findMany.mockResolvedValueOnce([
      {
        id: 'evt-pan-1',
        topic: API_OUTBOX_TOPICS.NBFC_INCRED_SUBMIT,
        status: OutboxStatus.PENDING,
        retryCount: 0,
        payloadJson,
      },
    ]);
    mockPrisma.outboxEvent.findUnique.mockResolvedValueOnce({
      id: 'evt-pan-1',
      topic: API_OUTBOX_TOPICS.NBFC_INCRED_SUBMIT,
      status: OutboxStatus.PENDING,
      retryCount: 0,
      payloadJson,
    });

    const batchRes = await queue.processBatch(5);

    expect(batchRes.published).toBe(1);
    expect(handler).toHaveBeenCalledWith({
      applicationId: 'app-1',
      encryptedPan: 'iv:tag:secret',
    });

    const updateCall = mockPrisma.outboxEvent.update.mock.calls[0][0];
    expect(updateCall.data.status).toBe(OutboxStatus.PUBLISHED);
    const savedWrapper = JSON.parse(updateCall.data.payloadJson);
    expect(savedWrapper.data.encryptedPan).toBeUndefined();
    expect(savedWrapper.financialMutationExecuted).toBe(true);
  });

  it('applies exponential backoff on transient errors and dead-letters + strips PII after maxRetries', async () => {
    queue.registerHandler(API_OUTBOX_TOPICS.NBFC_INCRED_SUBMIT, async () => {
      throw new Error('InCred upstream timeout');
    });

    const payloadJson = JSON.stringify({
      data: { applicationId: 'app-2', encryptedPan: 'iv:tag:secret' },
      sanitizeOnCompleteFields: ['encryptedPan'],
    });

    // 1. Transient failure (retryCount 0 -> 1, FAILED with nextRetryAt)
    mockPrisma.outboxEvent.findMany.mockResolvedValueOnce([
      {
        id: 'evt-fail-1',
        topic: API_OUTBOX_TOPICS.NBFC_INCRED_SUBMIT,
        status: OutboxStatus.PENDING,
        retryCount: 0,
        payloadJson,
      },
    ]);
    mockPrisma.outboxEvent.findUnique.mockResolvedValueOnce({
      id: 'evt-fail-1',
      status: OutboxStatus.PENDING,
      retryCount: 0,
      payloadJson,
    });

    const failRes = await queue.processBatch(5);
    expect(failRes.failed).toBe(1);
    const failUpdate = mockPrisma.outboxEvent.update.mock.calls[0][0];
    expect(failUpdate.data.status).toBe(OutboxStatus.FAILED);
    expect(failUpdate.data.retryCount).toBe(1);
    expect(JSON.parse(failUpdate.data.payloadJson).nextRetryAt).toBeDefined();

    // 2. Final failure (retryCount 4 -> 5, DEAD_LETTER + AuditEvent + encryptedPan stripped)
    mockPrisma.outboxEvent.update.mockClear();
    mockPrisma.outboxEvent.findMany.mockResolvedValueOnce([
      {
        id: 'evt-dlq-1',
        topic: API_OUTBOX_TOPICS.NBFC_INCRED_SUBMIT,
        status: OutboxStatus.FAILED,
        retryCount: 4,
        payloadJson,
      },
    ]);
    mockPrisma.outboxEvent.findUnique.mockResolvedValueOnce({
      id: 'evt-dlq-1',
      status: OutboxStatus.FAILED,
      retryCount: 4,
      payloadJson,
    });

    const dlqRes = await queue.processBatch(5);
    expect(dlqRes.deadLettered).toBe(1);
    const dlqUpdate = mockPrisma.outboxEvent.update.mock.calls[0][0];
    expect(dlqUpdate.data.status).toBe(OutboxStatus.DEAD_LETTER);
    expect(dlqUpdate.data.retryCount).toBe(5);
    expect(JSON.parse(dlqUpdate.data.payloadJson).data.encryptedPan).toBeUndefined();
    expect(mockPrisma.auditEvent.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        action: 'OUTBOX_DEAD_LETTER_EXHAUSTED',
        resourceId: 'evt-dlq-1',
      }),
    });
  });

  it('retries failed WebhookEvent rows and dead-letters after exhausting maxRetries', async () => {
    const replayer = jest
      .fn()
      .mockResolvedValueOnce(undefined)
      .mockRejectedValueOnce(new Error('DB transient error'));
    queue.registerWebhookReplayer(replayer);

    mockPrisma.webhookEvent.findMany.mockResolvedValueOnce([
      { id: 'wh-ok', status: 'FAILED', retryCount: 1 },
      { id: 'wh-exhaust', status: 'FAILED', retryCount: 4 },
    ]);

    const res = await queue.retryFailedWebhooks(10);
    expect(res.attempted).toBe(2);
    expect(res.succeeded).toBe(1);
    expect(res.deadLettered).toBe(1);

    expect(mockPrisma.webhookEvent.update).toHaveBeenCalledWith({
      where: { id: 'wh-exhaust' },
      data: expect.objectContaining({
        status: OutboxStatus.DEAD_LETTER,
        retryCount: 5,
      }),
    });
  });
});
