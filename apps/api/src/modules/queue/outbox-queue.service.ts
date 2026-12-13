import {
  Injectable,
  Logger,
  NotFoundException,
  OnModuleDestroy,
  OnModuleInit,
  Optional,
} from '@nestjs/common';
import { PrismaService } from '../../common/prisma.service';
import {
  API_OUTBOX_TOPICS,
  API_QUEUE_RETRY_POLICY,
  OutboxPayloadWrapper,
  OutboxStatus,
  RetryPolicyConfig,
  computeBackoffDelayMs,
} from './queue.constants';

export type OutboxJobHandler = (data: Record<string, any>) => Promise<void>;
export type WebhookReplayHandler = (webhookEventId: string) => Promise<void>;

@Injectable()
export class OutboxQueueService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(OutboxQueueService.name);
  public readonly instanceId: string;
  private readonly handlers = new Map<string, OutboxJobHandler>();
  private webhookReplayer?: WebhookReplayHandler;
  private timers: NodeJS.Timeout[] = [];
  private isProcessingBatch = false;
  private isShuttingDown = false;
  private readonly policy: RetryPolicyConfig = API_QUEUE_RETRY_POLICY;

  constructor(@Optional() private readonly prisma?: PrismaService) {
    this.instanceId = `api-queue-${Math.random().toString(36).substring(2, 9)}`;
  }

  onModuleInit() {
    if (process.env.NODE_ENV === 'test' || process.env.JEST_WORKER_ID) {
      return;
    }

    // Recover any stale leases left behind by a crashed API replica on boot
    this.recoverStaleLeases().catch((err) =>
      this.logger.warn(`Boot stale lease recovery failed: ${err.message}`),
    );

    // 2s outbox poll, 15s failed webhook retry, 60s stale lease recovery
    this.timers.push(
      setInterval(() => {
        if (!this.isShuttingDown) {
          this.processBatch(10).catch((err) =>
            this.logger.error(`Outbox poll error: ${err.message}`),
          );
        }
      }, 2000),
      setInterval(() => {
        if (!this.isShuttingDown) {
          this.retryFailedWebhooks(10).catch((err) =>
            this.logger.error(`Failed webhook retry error: ${err.message}`),
          );
        }
      }, 15000),
      setInterval(() => {
        if (!this.isShuttingDown) {
          this.recoverStaleLeases().catch((err) =>
            this.logger.error(`Stale lease recovery error: ${err.message}`),
          );
        }
      }, 60000),
    );
  }

  onModuleDestroy() {
    this.isShuttingDown = true;
    for (const timer of this.timers) {
      clearInterval(timer);
    }
    this.timers = [];
  }

  registerHandler(topic: string, handler: OutboxJobHandler): void {
    this.handlers.set(topic, handler);
  }

  registerWebhookReplayer(fn: WebhookReplayHandler): void {
    this.webhookReplayer = fn;
  }

  private isTestEnvironment(): boolean {
    return process.env.NODE_ENV === 'test' || Boolean(process.env.JEST_WORKER_ID);
  }

  private parseWrapper(payloadJson: string): OutboxPayloadWrapper {
    try {
      const parsed = JSON.parse(payloadJson);
      return {
        ...parsed,
        data: parsed?.data && typeof parsed.data === 'object' ? parsed.data : {},
      };
    } catch {
      return { data: {} };
    }
  }

  private stripSanitizedFields(wrapper: OutboxPayloadWrapper): void {
    if (
      Array.isArray(wrapper.sanitizeOnCompleteFields) &&
      wrapper.sanitizeOnCompleteFields.length > 0 &&
      wrapper.data
    ) {
      for (const field of wrapper.sanitizeOnCompleteFields) {
        delete wrapper.data[field];
      }
    }
  }

  /**
   * Enqueues a durable background job into OutboxEvent with optional idempotency deduplication.
   */
  async enqueue(
    topic: string,
    data: Record<string, any>,
    options?: { idempotencyKey?: string; sanitizeOnCompleteFields?: string[] },
  ): Promise<{ eventId: string; deduplicated: boolean }> {
    if (!this.prisma?.outboxEvent) {
      throw new Error('Prisma OutboxEvent model is unavailable.');
    }

    const idempotencyKey = options?.idempotencyKey;

    if (idempotencyKey) {
      const existingCandidates = await this.prisma.outboxEvent.findMany({
        where: {
          topic,
          status: { in: [OutboxStatus.PENDING, OutboxStatus.PROCESSING, OutboxStatus.FAILED] },
          retryCount: { lt: this.policy.maxRetries },
        },
        orderBy: { createdAt: 'desc' },
        take: 25,
      });

      for (const candidate of existingCandidates) {
        const wrapper = this.parseWrapper(candidate.payloadJson);
        if (wrapper.idempotencyKey === idempotencyKey) {
          this.triggerNow();
          return { eventId: candidate.id, deduplicated: true };
        }
      }
    }

    const wrapper: OutboxPayloadWrapper = {
      data: { ...data },
      ...(idempotencyKey ? { idempotencyKey } : {}),
      ...(options?.sanitizeOnCompleteFields?.length
        ? { sanitizeOnCompleteFields: options.sanitizeOnCompleteFields }
        : {}),
    };

    const created = await this.prisma.outboxEvent.create({
      data: {
        topic,
        payloadJson: JSON.stringify(wrapper),
        status: OutboxStatus.PENDING,
        retryCount: 0,
      },
    });

    this.triggerNow();
    return { eventId: created.id, deduplicated: false };
  }

  /**
   * Schedules an immediate non-overlapping batch run outside of Jest runs.
   */
  triggerNow(): void {
    if (this.isTestEnvironment() || this.isShuttingDown || this.isProcessingBatch) {
      return;
    }
    setImmediate(() => {
      if (!this.isShuttingDown) {
        this.processBatch(10).catch((err) =>
          this.logger.error(`Immediate outbox trigger failed: ${err.message}`),
        );
      }
    });
  }

  /**
   * Atomically claims an outbox event using an optimistic lease update.
   */
  async claimEvent(
    eventId: string,
    leaseDurationMs = 90000,
  ): Promise<{ claimed: boolean; wrapper: OutboxPayloadWrapper }> {
    if (!this.prisma?.outboxEvent) {
      return { claimed: false, wrapper: { data: {} } };
    }

    const event = await this.prisma.outboxEvent.findUnique({ where: { id: eventId } });
    if (!event) return { claimed: false, wrapper: { data: {} } };

    const wrapper = this.parseWrapper(event.payloadJson);
    const now = Date.now();

    if (event.status === OutboxStatus.PROCESSING && wrapper.leaseExpiresAt) {
      const leaseExpiry = new Date(wrapper.leaseExpiresAt).getTime();
      if (now < leaseExpiry) {
        return { claimed: false, wrapper };
      }
    }

    if (wrapper.nextRetryAt && new Date(wrapper.nextRetryAt).getTime() > now) {
      return { claimed: false, wrapper };
    }

    wrapper.lockedBy = this.instanceId;
    wrapper.leaseExpiresAt = new Date(now + leaseDurationMs).toISOString();
    wrapper.lastHeartbeatAt = new Date(now).toISOString();

    const updateRes = await this.prisma.outboxEvent.updateMany({
      where: {
        id: eventId,
        status: { in: [OutboxStatus.PENDING, OutboxStatus.FAILED, OutboxStatus.PROCESSING] },
      },
      data: {
        status: OutboxStatus.PROCESSING,
        payloadJson: JSON.stringify(wrapper),
      },
    });

    if (updateRes.count === 0) {
      return { claimed: false, wrapper };
    }

    return { claimed: true, wrapper };
  }

  /**
   * Processes pending/failed API-owned outbox jobs for which handlers are registered.
   */
  async processBatch(limit = 10): Promise<{
    processed: number;
    published: number;
    failed: number;
    deadLettered: number;
    skippedLease: number;
  }> {
    if (!this.prisma?.outboxEvent || this.isProcessingBatch) {
      return { processed: 0, published: 0, failed: 0, deadLettered: 0, skippedLease: 0 };
    }

    const registeredTopics = Array.from(this.handlers.keys());
    if (registeredTopics.length === 0) {
      return { processed: 0, published: 0, failed: 0, deadLettered: 0, skippedLease: 0 };
    }

    this.isProcessingBatch = true;
    let published = 0;
    let failed = 0;
    let deadLettered = 0;
    let skippedLease = 0;

    try {
      const events = await this.prisma.outboxEvent.findMany({
        where: {
          topic: { in: registeredTopics },
          status: { in: [OutboxStatus.PENDING, OutboxStatus.FAILED] },
          retryCount: { lt: this.policy.maxRetries },
        },
        take: limit,
        orderBy: { createdAt: 'asc' },
      });

      for (const event of events) {
        const claimResult = await this.claimEvent(event.id);
        if (!claimResult.claimed) {
          skippedLease++;
          continue;
        }

        const wrapper = claimResult.wrapper;

        if (wrapper.financialMutationExecuted) {
          this.stripSanitizedFields(wrapper);
          wrapper.processedAt = new Date().toISOString();
          await this.prisma.outboxEvent.update({
            where: { id: event.id },
            data: {
              status: OutboxStatus.PUBLISHED,
              payloadJson: JSON.stringify(wrapper),
            },
          });
          published++;
          continue;
        }

        const handler = this.handlers.get(event.topic);
        if (!handler) {
          skippedLease++;
          continue;
        }

        try {
          await handler({ ...wrapper.data });

          this.stripSanitizedFields(wrapper);
          wrapper.financialMutationExecuted = true;
          wrapper.processedAt = new Date().toISOString();
          delete wrapper.lockedBy;
          delete wrapper.leaseExpiresAt;

          await this.prisma.outboxEvent.update({
            where: { id: event.id },
            data: {
              status: OutboxStatus.PUBLISHED,
              payloadJson: JSON.stringify(wrapper),
            },
          });
          published++;
        } catch (err: any) {
          const nextRetry = event.retryCount + 1;
          const errorMessage = err?.message || 'Unknown outbox handler error';
          delete wrapper.lockedBy;
          delete wrapper.leaseExpiresAt;

          if (nextRetry >= this.policy.maxRetries) {
            this.stripSanitizedFields(wrapper);
            wrapper.lastError = errorMessage;
            wrapper.deadLetterAt = new Date().toISOString();
            wrapper.deadLetterReason = `Max retry attempts (${this.policy.maxRetries}) exhausted. Last error: ${errorMessage}`;

            await this.prisma.outboxEvent.update({
              where: { id: event.id },
              data: {
                status: OutboxStatus.DEAD_LETTER,
                retryCount: nextRetry,
                payloadJson: JSON.stringify(wrapper),
              },
            });

            if (this.prisma.auditEvent?.create) {
              await this.prisma.auditEvent
                .create({
                  data: {
                    action: 'OUTBOX_DEAD_LETTER_EXHAUSTED',
                    resourceType: 'OUTBOX_EVENT',
                    resourceId: event.id,
                    metadataJson: JSON.stringify({
                      topic: event.topic,
                      retryCount: nextRetry,
                      error: errorMessage,
                      timestamp: new Date().toISOString(),
                    }),
                  },
                })
                .catch(() => {});
            }

            deadLettered++;
          } else {
            const backoffDelay = computeBackoffDelayMs(nextRetry, this.policy);
            wrapper.lastError = errorMessage;
            wrapper.nextRetryAt = new Date(Date.now() + backoffDelay).toISOString();

            await this.prisma.outboxEvent.update({
              where: { id: event.id },
              data: {
                status: OutboxStatus.FAILED,
                retryCount: nextRetry,
                payloadJson: JSON.stringify(wrapper),
              },
            });
            failed++;
          }
        }
      }

      return {
        processed: published + failed + deadLettered,
        published,
        failed,
        deadLettered,
        skippedLease,
      };
    } finally {
      this.isProcessingBatch = false;
    }
  }

  /**
   * Recovers API-owned PROCESSING events whose lease expired due to a process crash.
   */
  async recoverStaleLeases(staleFallbackMs = 120000): Promise<{
    recovered: number;
    completed: number;
  }> {
    if (!this.prisma?.outboxEvent) return { recovered: 0, completed: 0 };

    const apiTopics = Object.values(API_OUTBOX_TOPICS);
    const stuckEvents = await this.prisma.outboxEvent.findMany({
      where: {
        topic: { in: apiTopics },
        status: OutboxStatus.PROCESSING,
      },
      take: 50,
    });

    const now = Date.now();
    let recovered = 0;
    let completed = 0;

    for (const evt of stuckEvents) {
      const wrapper = this.parseWrapper(evt.payloadJson);
      const isExpired = wrapper.leaseExpiresAt
        ? new Date(wrapper.leaseExpiresAt).getTime() < now
        : now - new Date(evt.createdAt).getTime() > staleFallbackMs;

      if (!isExpired) continue;

      delete wrapper.lockedBy;
      delete wrapper.leaseExpiresAt;

      if (wrapper.financialMutationExecuted) {
        this.stripSanitizedFields(wrapper);
        wrapper.processedAt = new Date().toISOString();
        await this.prisma.outboxEvent.update({
          where: { id: evt.id },
          data: {
            status: OutboxStatus.PUBLISHED,
            payloadJson: JSON.stringify(wrapper),
          },
        });
        completed++;
      } else {
        await this.prisma.outboxEvent.update({
          where: { id: evt.id },
          data: {
            status: OutboxStatus.PENDING,
            retryCount: evt.retryCount + 1,
            payloadJson: JSON.stringify(wrapper),
          },
        });
        recovered++;
      }
    }

    if (recovered > 0 || completed > 0) {
      this.logger.warn(
        `Recovered ${recovered} stale API outbox job(s) to PENDING and finalized ${completed} completed job(s).`,
      );
    }

    return { recovered, completed };
  }

  /**
   * Retries failed or stale PENDING WebhookEvent rows up to maxRetries before dead-lettering.
   */
  async retryFailedWebhooks(limit = 10): Promise<{
    attempted: number;
    succeeded: number;
    failed: number;
    deadLettered: number;
  }> {
    if (!this.prisma?.webhookEvent || !this.webhookReplayer) {
      return { attempted: 0, succeeded: 0, failed: 0, deadLettered: 0 };
    }

    const staleCutoff = new Date(Date.now() - 60000);
    const candidates = await this.prisma.webhookEvent.findMany({
      where: {
        retryCount: { lt: this.policy.maxRetries },
        OR: [
          { status: 'FAILED' },
          { status: 'PENDING', createdAt: { lt: staleCutoff } },
        ],
      },
      orderBy: { createdAt: 'asc' },
      take: limit,
    });

    let attempted = 0;
    let succeeded = 0;
    let failed = 0;
    let deadLettered = 0;

    for (const evt of candidates) {
      attempted++;
      try {
        await this.webhookReplayer(evt.id);
        succeeded++;
      } catch (err: any) {
        const nextRetry = (evt.retryCount || 0) + 1;
        const isDead = nextRetry >= this.policy.maxRetries;
        await this.prisma.webhookEvent
          .update({
            where: { id: evt.id },
            data: {
              status: isDead ? OutboxStatus.DEAD_LETTER : 'FAILED',
              retryCount: nextRetry,
              errorMessage: err?.message || 'Webhook retry failed',
            },
          })
          .catch(() => {});

        if (isDead) deadLettered++;
        else failed++;
      }
    }

    return { attempted, succeeded, failed, deadLettered };
  }

  async findLatestJobByIdempotencyKey(topic: string, idempotencyKey: string) {
    if (!this.prisma?.outboxEvent) return null;
    const candidates = await this.prisma.outboxEvent.findMany({
      where: { topic },
      orderBy: { createdAt: 'desc' },
      take: 25,
    });

    for (const evt of candidates) {
      const wrapper = this.parseWrapper(evt.payloadJson);
      if (wrapper.idempotencyKey === idempotencyKey) {
        return {
          id: evt.id,
          status: evt.status,
          retryCount: evt.retryCount,
          lastError: wrapper.lastError || wrapper.deadLetterReason || null,
          createdAt: evt.createdAt,
        };
      }
    }
    return null;
  }

  async getQueueHealth() {
    if (!this.prisma?.outboxEvent || !this.prisma?.webhookEvent) {
      return {
        instanceId: this.instanceId,
        outbox: { pending: 0, processing: 0, failed: 0, deadLetter: 0, published: 0 },
        webhooks: { failed: 0, deadLetter: 0, pending: 0 },
      };
    }

    const [pending, processing, failed, deadLetter, published, whFailed, whDeadLetter, whPending] =
      await Promise.all([
        this.prisma.outboxEvent.count({ where: { status: OutboxStatus.PENDING } }),
        this.prisma.outboxEvent.count({ where: { status: OutboxStatus.PROCESSING } }),
        this.prisma.outboxEvent.count({ where: { status: OutboxStatus.FAILED } }),
        this.prisma.outboxEvent.count({ where: { status: OutboxStatus.DEAD_LETTER } }),
        this.prisma.outboxEvent.count({ where: { status: OutboxStatus.PUBLISHED } }),
        this.prisma.webhookEvent.count({ where: { status: 'FAILED' } }),
        this.prisma.webhookEvent.count({ where: { status: OutboxStatus.DEAD_LETTER } }),
        this.prisma.webhookEvent.count({ where: { status: 'PENDING' } }),
      ]);

    return {
      instanceId: this.instanceId,
      registeredTopics: Array.from(this.handlers.keys()),
      outbox: { pending, processing, failed, deadLetter, published },
      webhooks: { failed: whFailed, deadLetter: whDeadLetter, pending: whPending },
      timestamp: new Date().toISOString(),
    };
  }

  async reprocessDeadLetter(eventId: string) {
    if (!this.prisma?.outboxEvent) {
      throw new NotFoundException('Outbox store unavailable');
    }

    const evt = await this.prisma.outboxEvent.findUnique({ where: { id: eventId } });
    if (!evt) {
      throw new NotFoundException(`Outbox event ${eventId} not found.`);
    }

    const wrapper = this.parseWrapper(evt.payloadJson);
    delete wrapper.deadLetterAt;
    delete wrapper.deadLetterReason;
    delete wrapper.nextRetryAt;
    delete wrapper.lastError;
    delete wrapper.lockedBy;
    delete wrapper.leaseExpiresAt;

    const updated = await this.prisma.outboxEvent.update({
      where: { id: eventId },
      data: {
        status: OutboxStatus.PENDING,
        retryCount: 0,
        payloadJson: JSON.stringify(wrapper),
      },
    });

    this.triggerNow();
    return { reprocessed: true, eventId: updated.id, status: updated.status };
  }

  async replayWebhook(webhookEventId: string) {
    if (!this.webhookReplayer) {
      throw new Error('No webhook replayer is registered.');
    }
    await this.webhookReplayer(webhookEventId);
    return { replayed: true, webhookEventId };
  }
}
