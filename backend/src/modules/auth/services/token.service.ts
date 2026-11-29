import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService, JwtSignOptions } from '@nestjs/jwt';
import * as argon2 from 'argon2';
import { randomUUID } from 'crypto';
import { PrismaService } from '../../../core/prisma/prisma.service';
import { RedisService } from '../../../core/redis/redis.service';
import { JwtPayload } from '../../../common/auth/jwt.strategy';

export interface IssuedTokens {
  accessToken: string;
  refreshToken: string;
}

/**
 * Issues the single bearer `token` the client stores (a short-lived JWT access token)
 * plus a rotating refresh token (professional addition). Refresh tokens are stored
 * hashed; a Redis denylist lets logout revoke immediately.
 */
@Injectable()
export class TokenService {
  constructor(
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
  ) {}

  async issue(
    customerId: number,
    phone: string | undefined,
    meta: { ip?: string; userAgent?: string } = {},
  ): Promise<IssuedTokens> {
    const payload: JwtPayload = { sub: customerId, type: 'customer', phone };
    const accessToken = await this.jwt.signAsync(payload, {
      secret: this.config.get<string>('jwt.accessSecret'),
      expiresIn: this.config.get<string>('jwt.accessTtl') ?? '3600s',
    } as JwtSignOptions);

    const refreshRaw = randomUUID() + randomUUID();
    const refreshToken = await this.jwt.signAsync(
      { sub: customerId, jti: refreshRaw },
      {
        secret: this.config.get<string>('jwt.refreshSecret'),
        expiresIn: this.config.get<string>('jwt.refreshTtl') ?? '30d',
      } as JwtSignOptions,
    );
    const tokenHash = await argon2.hash(refreshToken);
    const ttlDays = 30;
    await this.prisma.refreshToken.create({
      data: {
        customerId,
        tokenHash,
        userAgent: meta.userAgent,
        ip: meta.ip,
        expiresAt: new Date(Date.now() + ttlDays * 24 * 60 * 60 * 1000),
      },
    });

    return { accessToken, refreshToken };
  }

  async rotate(
    refreshToken: string,
    meta: { ip?: string; userAgent?: string } = {},
  ): Promise<IssuedTokens | null> {
    let decoded: { sub: number } | null = null;
    try {
      decoded = await this.jwt.verifyAsync<{ sub: number }>(refreshToken, {
        secret: this.config.get<string>('jwt.refreshSecret'),
      });
    } catch {
      return null;
    }
    if (!decoded) return null;

    if (await this.redis.exists(`revoked_refresh:${refreshToken}`)) {
      return null;
    }

    const candidates = await this.prisma.refreshToken.findMany({
      where: {
        customerId: decoded.sub,
        revokedAt: null,
        expiresAt: { gt: new Date() },
      },
    });
    let matched = null as (typeof candidates)[number] | null;
    for (const c of candidates) {
      if (await argon2.verify(c.tokenHash, refreshToken)) {
        matched = c;
        break;
      }
    }
    if (!matched) return null;

    await this.prisma.refreshToken.update({
      where: { id: matched.id },
      data: { revokedAt: new Date() },
    });

    const customer = await this.prisma.customer.findUnique({
      where: { id: decoded.sub },
    });
    return this.issue(decoded.sub, customer?.phone, meta);
  }

  async revokeAll(customerId: number): Promise<void> {
    await this.prisma.refreshToken.updateMany({
      where: { customerId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }
}
