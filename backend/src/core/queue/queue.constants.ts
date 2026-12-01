/** Named BullMQ queues used across the backend. */
export const QUEUE_NAMES = {
  SMS: 'sms',
  PUSH: 'push',
  EMAIL: 'email',
  /** Driver-search rounds and offer-expiry jobs (dispatch feature). */
  DISPATCH: 'dispatch',
  /** Scheduled side effects: auto-cancel, ad start/stop, document-expiry, etc. */
  SCHEDULER: 'scheduler',
} as const;

export type QueueName = (typeof QUEUE_NAMES)[keyof typeof QUEUE_NAMES];

export const ALL_QUEUE_NAMES: QueueName[] = Object.values(QUEUE_NAMES);

/** Default job options applied when a queue is created. */
export const DEFAULT_JOB_OPTIONS = {
  attempts: 3,
  backoff: { type: 'exponential' as const, delay: 5000 },
  removeOnComplete: { age: 3600, count: 1000 },
  removeOnFail: { age: 24 * 3600 },
};
