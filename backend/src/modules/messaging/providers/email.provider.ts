import { Injectable, Logger } from '@nestjs/common';
import { EmailJob, EmailProvider } from '../messaging.types';

/**
 * Default email provider: logs the message. A real SMTP provider can be slotted in behind
 * the EmailProvider interface later (e.g. with nodemailer) without changing callers. Email
 * is secondary on this platform — SMS (AfroMessage) and push carry the important alerts —
 * so the log driver is the safe default and adds no dependency.
 */
@Injectable()
export class LogEmailProvider implements EmailProvider {
  private readonly logger = new Logger('EmailProvider');

  send(job: EmailJob): Promise<void> {
    this.logger.debug(`[EMAIL] -> ${job.to}: ${job.subject}`);
    return Promise.resolve();
  }
}
