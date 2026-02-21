export enum DeliveryStatus {
  PENDING = 'pending',
  SUCCESS = 'success',
  FAILED = 'failed',
  RETRYING = 'retrying',
  DEAD = 'dead',
}

export enum EventType {
  CONTACT_CREATED = 'contact.created',
  CONTACT_UPDATED = 'contact.updated',
  CONTACT_DELETED = 'contact.deleted',
  PIPELINE_STAGE_CHANGED = 'pipeline.stage_changed',
  PIPELINE_CREATED = 'pipeline.created',
  DEAL_WON = 'deal.won',
  DEAL_LOST = 'deal.lost',
  TASK_COMPLETED = 'task.completed',
  INVOICE_PAID = 'invoice.paid',
}

export enum SubscriptionStatus {
  ACTIVE = 'active',
  DISABLED = 'disabled',
}

export const QUEUE_NAMES = {
  DELIVERY: 'webhook.delivery',
  RETRY: 'webhook.retry',
  DLQ: 'webhook.dlq',
} as const;
