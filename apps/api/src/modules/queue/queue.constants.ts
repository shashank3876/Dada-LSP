export enum API_OUTBOX_TOPICS {
  NBFC_INCRED_SUBMIT = 'nbfc.incred.submit',
  NOTIFICATION_LOAN_STEP = 'notification.loan_step',
  NOTIFICATION_WHATSAPP_UPDATE = 'notification.whatsapp_update',
  WEBHOOK_NBFC_PROCESS = 'webhook.nbfc.process',
  WEBHOOK_INCRED_PROCESS = 'webhook.incred.process',
}

export enum OutboxStatus {
  PENDING = 'PENDING',
  PROCESSING = 'PROCESSING',
  PUBLISHED = 'PUBLISHED',
  FAILED = 'FAILED',
  DEAD_LETTER = 'DEAD_LETTER',
}

export interface RetryPolicyConfig {
  maxRetries: number;
  baseDelayMs: number;
  maxDelayMs: number;
  factor: number;
  jitter: boolean;
}

export const API_QUEUE_RETRY_POLICY: RetryPolicyConfig = {
  maxRetries: 5,
  baseDelayMs: 2000,
  maxDelayMs: 120000, // 2 minutes
  factor: 2,
  jitter: true,
};

export interface OutboxPayloadWrapper {
  data: Record<string, any>;
  idempotencyKey?: string;
  sanitizeOnCompleteFields?: string[];
  lockedBy?: string;
  leaseExpiresAt?: string;
  lastHeartbeatAt?: string;
  financialMutationExecuted?: boolean;
  lastError?: string;
  nextRetryAt?: string;
  processedAt?: string;
  deadLetterAt?: string;
  deadLetterReason?: string;
}

export function computeBackoffDelayMs(
  retryCount: number,
  policy: RetryPolicyConfig = API_QUEUE_RETRY_POLICY,
): number {
  const exponential = policy.baseDelayMs * Math.pow(policy.factor, retryCount);
  const capped = Math.min(policy.maxDelayMs, exponential);
  const jitterAmount = policy.jitter ? Math.floor(Math.random() * (capped * 0.2)) : 0;
  return capped + jitterAmount;
}
