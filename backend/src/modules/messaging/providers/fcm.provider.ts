import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createSign } from 'crypto';
import { readFile } from 'fs/promises';
import { PushJob, PushProvider } from '../messaging.types';

interface ServiceAccount {
  project_id: string;
  client_email: string;
  private_key: string;
  token_uri: string;
}

/**
 * Firebase Cloud Messaging provider using the HTTP v1 API — with only Node built-ins
 * (crypto + fetch), so no firebase-admin dependency is added.
 *
 * It reads the Google service-account JSON, signs a short-lived OAuth2 JWT assertion,
 * exchanges it for an access token (cached until just before expiry), then POSTs the
 * message to the v1 send endpoint. Falls back to LogPushProvider when PUSH_DRIVER is not
 * `fcm` or the service-account path is missing.
 */
@Injectable()
export class FcmProvider implements PushProvider {
  private readonly logger = new Logger(FcmProvider.name);
  private account: ServiceAccount | null = null;
  private accessToken: { value: string; expiresAt: number } | null = null;

  constructor(private readonly config: ConfigService) {}

  async send(job: PushJob): Promise<{ providerMessageId?: string }> {
    const account = await this.loadAccount();
    const token = await this.getAccessToken(account);

    const message: Record<string, unknown> = {
      notification: { title: job.title, body: job.body },
      data: job.data,
    };
    if (job.token) message.token = job.token;
    else if (job.topic) message.topic = job.topic;
    else throw new Error('push job needs a token or a topic');

    const res = await fetch(
      `https://fcm.googleapis.com/v1/projects/${account.project_id}/messages:send`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ message }),
      },
    );
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      throw new Error(`FCM HTTP ${res.status}: ${text.slice(0, 200)}`);
    }
    const body = (await res.json().catch(() => ({}))) as { name?: string };
    return { providerMessageId: body.name };
  }

  private async loadAccount(): Promise<ServiceAccount> {
    if (this.account) return this.account;
    const path = this.config.get<string>('push.fcm.serviceAccountPath');
    if (!path) throw new Error('FCM_SERVICE_ACCOUNT_PATH not configured');
    const raw = await readFile(path, 'utf8');
    this.account = JSON.parse(raw) as ServiceAccount;
    return this.account;
  }

  private async getAccessToken(account: ServiceAccount): Promise<string> {
    const now = Math.floor(Date.now() / 1000);
    if (this.accessToken && this.accessToken.expiresAt - 60 > now) {
      return this.accessToken.value;
    }
    const assertion = this.signAssertion(account, now);
    const res = await fetch(account.token_uri, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
        assertion,
      }),
    });
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      throw new Error(`Google token HTTP ${res.status}: ${text.slice(0, 200)}`);
    }
    const body = (await res.json()) as {
      access_token: string;
      expires_in: number;
    };
    this.accessToken = {
      value: body.access_token,
      expiresAt: now + body.expires_in,
    };
    return body.access_token;
  }

  private signAssertion(account: ServiceAccount, now: number): string {
    const header = this.b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
    const claims = this.b64url(
      JSON.stringify({
        iss: account.client_email,
        scope: 'https://www.googleapis.com/auth/firebase.messaging',
        aud: account.token_uri,
        iat: now,
        exp: now + 3600,
      }),
    );
    const signingInput = `${header}.${claims}`;
    const signature = createSign('RSA-SHA256')
      .update(signingInput)
      .sign(account.private_key);
    return `${signingInput}.${this.b64urlBuf(signature)}`;
  }

  private b64url(input: string): string {
    return this.b64urlBuf(Buffer.from(input));
  }

  private b64urlBuf(buf: Buffer): string {
    return buf
      .toString('base64')
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/, '');
  }
}

/** Dev/no-credential fallback: logs the push instead of sending it. */
@Injectable()
export class LogPushProvider implements PushProvider {
  private readonly logger = new Logger('PushProvider');

  send(job: PushJob): Promise<{ providerMessageId?: string }> {
    const target = job.token ? `token ${job.token.slice(0, 8)}…` : `topic ${job.topic}`;
    this.logger.debug(`[PUSH] -> ${target}: ${job.title} — ${job.body}`);
    return Promise.resolve({});
  }
}
