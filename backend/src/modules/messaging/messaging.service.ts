import { Injectable } from '@nestjs/common';
import { QueueService } from '../../core/queue/queue.service';
import { QUEUE_NAMES } from '../../core/queue/queue.constants';
import { EmailJob, PushJob, SmsJob } from './messaging.types';

/**
 * The enqueue API every other module uses for outbound messaging. Controllers/services
 * call these and return immediately; the MessagingWorker does the actual provider call
 * on the queue with retries. If Redis is down the enqueue degrades to a no-op (logged by
 * QueueService) so a request never fails because messaging is unavailable.
 */
@Injectable()
export class MessagingService {
  constructor(private readonly queue: QueueService) {}

  sendSms(job: SmsJob): Promise<boolean> {
    return this.queue.enqueue(QUEUE_NAMES.SMS, job.purpose, job);
  }

  sendPush(job: PushJob): Promise<boolean> {
    return this.queue.enqueue(QUEUE_NAMES.PUSH, 'push', job);
  }

  /** Push the same notification to many device tokens (one job each). */
  async sendPushMany(
    tokens: string[],
    base: Omit<PushJob, 'token' | 'topic'>,
  ): Promise<void> {
    await Promise.all(
      tokens.filter(Boolean).map((token) => this.sendPush({ ...base, token })),
    );
  }

  sendEmail(job: EmailJob): Promise<boolean> {
    return this.queue.enqueue(QUEUE_NAMES.EMAIL, 'email', job);
  }
}
