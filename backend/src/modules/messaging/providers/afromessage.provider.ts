import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { SmsJob, SmsProvider } from '../messaging.types';

/**
 * AfroMessage SMS provider. Uses the hosted send API with a bearer token (Node's built-in
 * fetch — no extra package). When SMS_DRIVER is not `afromessage` or the token is missing,
 * MessagingModule wires the LogSmsProvider instead, so dev works with no credentials.
 *
 * Docs: POST {baseUrl}/send with Authorization: Bearer <token> and a JSON body
 * { from, sender, to, message }. Response: { acknowledge: 'success', response: {...} }.
 */
@Injectable()
export class AfroMessageProvider implements SmsProvider {
  private readonly logger = new Logger(AfroMessageProvider.name);

  constructor(private readonly config: ConfigService) {}

  async send(job: SmsJob): Promise<{ providerMessageId?: string }> {
    const baseUrl = this.config.get<string>('sms.afroMessage.baseUrl')!;
    const token = this.config.get<string>('sms.afroMessage.token')!;
    const identifierId = this.config.get<string>('sms.afroMessage.identifierId');
    const senderName = this.config.get<string>('sms.afroMessage.senderName');

    const res = await fetch(`${baseUrl.replace(/\/+$/, '')}/send`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: identifierId || undefined,
        sender: senderName || undefined,
        to: job.phone,
        message: job.message,
      }),
    });

    if (!res.ok) {
      const text = await res.text().catch(() => '');
      throw new Error(`AfroMessage HTTP ${res.status}: ${text.slice(0, 200)}`);
    }
    const body = (await res.json().catch(() => ({}))) as {
      acknowledge?: string;
      response?: { message_id?: string };
    };
    if (body.acknowledge && body.acknowledge !== 'success') {
      throw new Error(`AfroMessage rejected: ${JSON.stringify(body).slice(0, 200)}`);
    }
    return { providerMessageId: body.response?.message_id };
  }
}

/** Dev/no-credential fallback: logs the SMS instead of sending it. */
@Injectable()
export class LogSmsProvider implements SmsProvider {
  private readonly logger = new Logger('SmsProvider');

  send(job: SmsJob): Promise<{ providerMessageId?: string }> {
    this.logger.debug(`[SMS:${job.purpose}] -> ${job.phone}: ${job.message}`);
    return Promise.resolve({ providerMessageId: undefined });
  }
}
