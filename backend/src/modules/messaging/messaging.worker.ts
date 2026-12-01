import { Inject, Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { Job } from 'bullmq';
import { PrismaService } from '../../core/prisma/prisma.service';
import { QueueService } from '../../core/queue/queue.service';
import { QUEUE_NAMES } from '../../core/queue/queue.constants';
import {
  EmailJob,
  EmailProvider,
  EMAIL_PROVIDER,
  PushJob,
  PushProvider,
  PUSH_PROVIDER,
  SmsJob,
  SmsProvider,
  SMS_PROVIDER,
} from './messaging.types';

/**
 * Registers the SMS, push and email workers on boot. Each worker calls its provider and
 * records the outcome (SmsLog / PushNotificationLog). Throwing makes BullMQ retry with
 * the queue's exponential backoff; the final failure is logged, not fatal.
 *
 * The SMS body is logged as metadata only via `purpose` (never the text) because it can
 * contain an OTP — matching the schema comment on SmsLog.
 */
@Injectable()
export class MessagingWorker implements OnModuleInit {
  private readonly logger = new Logger(MessagingWorker.name);

  constructor(
    private readonly queue: QueueService,
    private readonly prisma: PrismaService,
    @Inject(SMS_PROVIDER) private readonly sms: SmsProvider,
    @Inject(PUSH_PROVIDER) private readonly push: PushProvider,
    @Inject(EMAIL_PROVIDER) private readonly email: EmailProvider,
  ) {}

  onModuleInit(): void {
    this.queue.registerWorker<SmsJob>(QUEUE_NAMES.SMS, (job) =>
      this.handleSms(job),
    );
    this.queue.registerWorker<PushJob>(QUEUE_NAMES.PUSH, (job) =>
      this.handlePush(job),
    );
    this.queue.registerWorker<EmailJob>(QUEUE_NAMES.EMAIL, (job) =>
      this.handleEmail(job),
    );
  }

  private async handleSms(job: Job<SmsJob>): Promise<void> {
    const { phone, purpose } = job.data;
    try {
      const { providerMessageId } = await this.sms.send(job.data);
      await this.logSms(phone, purpose, 'sent', job.attemptsMade + 1, {
        providerMessageId,
      });
    } catch (err) {
      await this.logSms(phone, purpose, 'failed', job.attemptsMade + 1, {
        error: (err as Error).message,
      });
      throw err;
    }
  }

  private async handlePush(job: Job<PushJob>): Promise<void> {
    const d = job.data;
    try {
      const { providerMessageId } = await this.push.send(d);
      await this.logPush(d, 'sent', { providerMessageId });
    } catch (err) {
      await this.logPush(d, 'failed', { error: (err as Error).message });
      throw err;
    }
  }

  private async handleEmail(job: Job<EmailJob>): Promise<void> {
    await this.email.send(job.data);
  }

  private async logSms(
    phone: string,
    purpose: string,
    status: 'sent' | 'failed',
    attempts: number,
    extra: { providerMessageId?: string; error?: string },
  ): Promise<void> {
    try {
      await this.prisma.smsLog.create({
        data: {
          phone,
          purpose,
          status,
          attempts,
          providerMessageId: extra.providerMessageId ?? null,
          error: extra.error ?? null,
          sentAt: status === 'sent' ? new Date() : null,
        },
      });
    } catch (err) {
      this.logger.warn(`SmsLog write failed: ${(err as Error).message}`);
    }
  }

  private async logPush(
    job: PushJob,
    status: 'sent' | 'failed',
    extra: { providerMessageId?: string; error?: string },
  ): Promise<void> {
    try {
      await this.prisma.pushNotificationLog.create({
        data: {
          actorType: job.actorType ?? null,
          actorId: job.actorId ?? null,
          topic: job.topic ?? null,
          title: job.title,
          body: job.body,
          data: job.data ?? undefined,
          status,
          providerMessageId: extra.providerMessageId ?? null,
          error: extra.error ?? null,
          sentAt: status === 'sent' ? new Date() : null,
        },
      });
    } catch (err) {
      this.logger.warn(`PushNotificationLog write failed: ${(err as Error).message}`);
    }
  }
}
