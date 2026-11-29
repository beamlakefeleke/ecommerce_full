import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as argon2 from 'argon2';
import { randomInt, randomUUID } from 'crypto';
import { RedisService } from '../../../core/redis/redis.service';

export type OtpPurpose =
  | 'phone_verification'
  | 'password_reset'
  | 'email_verification';

/**
 * OTP generation/verification. Codes are stored hashed in Redis with a TTL. In
 * production, delivery (SMS/email) is enqueued on BullMQ; here we log in dev so the
 * flow is testable without a provider configured.
 */
@Injectable()
export class OtpService {
  private readonly logger = new Logger(OtpService.name);

  constructor(
    private readonly redis: RedisService,
    private readonly config: ConfigService,
  ) {}

  private key(purpose: OtpPurpose, identifier: string): string {
    return `otp:${purpose}:${identifier}`;
  }

  private resetTokenKey(identifier: string): string {
    return `reset_token:${identifier}`;
  }

  async issue(purpose: OtpPurpose, identifier: string): Promise<string> {
    const length = this.config.get<number>('otp.length') ?? 6;
    const ttl = this.config.get<number>('otp.ttlSeconds') ?? 120;
    const min = Math.pow(10, length - 1);
    const code = String(randomInt(min, min * 10));
    const hash = await argon2.hash(code);
    await this.redis.set(this.key(purpose, identifier), hash, ttl);

    if (this.config.get<string>('env') !== 'production') {
      this.logger.debug(`OTP for ${purpose}:${identifier} = ${code}`);
    }
    // TODO: enqueue SMS/email delivery on BullMQ (otp-delivery queue).
    return code;
  }

  async verify(
    purpose: OtpPurpose,
    identifier: string,
    code: string,
  ): Promise<boolean> {
    const hash = await this.redis.get(this.key(purpose, identifier));
    if (!hash) return false;
    const ok = await argon2.verify(hash, code);
    if (ok) {
      await this.redis.del(this.key(purpose, identifier));
    }
    return ok;
  }

  /** Issue a one-time reset token the client later sends back as `reset_token`. */
  async issueResetToken(identifier: string): Promise<string> {
    const ttl = (this.config.get<number>('otp.ttlSeconds') ?? 120) * 5;
    const token = randomUUID().replace(/-/g, '');
    const hash = await argon2.hash(token);
    await this.redis.set(this.resetTokenKey(identifier), hash, ttl);
    return token;
  }

  async verifyResetToken(identifier: string, token: string): Promise<boolean> {
    const hash = await this.redis.get(this.resetTokenKey(identifier));
    if (!hash) return false;
    return argon2.verify(hash, token);
  }

  async consumeResetToken(identifier: string): Promise<void> {
    await this.redis.del(this.resetTokenKey(identifier));
  }
}
