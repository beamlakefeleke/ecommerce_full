import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService, JwtSignOptions } from '@nestjs/jwt';
import * as argon2 from 'argon2';
import { createHash, randomUUID } from 'crypto';
import { PrismaService } from '../../../core/prisma/prisma.service';
import { RedisService } from '../../../core/redis/redis.service';
import { ActorType, JwtPayload } from '../../../common/auth/actor.types';

export interface IssuedTokens {
  accessToken: string;
  refreshToken: string;
}

/** Everything the access-token payload may carry, per actor. */
export interface TokenClaims {
  type: ActorType;
  phone?: string;
  storeId?: number;
  vendorId?: number;
  roleId?: number;
  isSuperAdmin?: boolean;
}

export interface IssueMeta {
  ip?: string;
  userAgent?: string;
}

/**
 * Issues the bearer access token the client stores plus a rotating refresh token
 * (hashed at rest). Actor-aware: the same service issues tokens for customers, vendors,
 * vendor employees, delivery men and admins.
 *
 * Refresh-token lookup is O(1): a SHA-256 `lookupHash` (indexed, unique) finds the row,
 * then argon2 verifies the full token in constant time. A Redis denylist lets logout
 * revoke a refresh token immediately even before its row is rotated.
 */
@Injectable()
export class TokenService {
  constructor(
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
  ) {}

  /**
   * Issue tokens for any actor. The customer path keeps its original two-argument shape
   * via the `issue(customerId, phone)` overload below.
   */
  async issueFor(
    actorId: number,
    claims: TokenClaims,
    meta: IssueMeta = {},
  ): Promise<IssuedTokens> {
    const payload: JwtPayload = {
      sub: actorId,
      type: claims.type,
      phone: claims.phone,
      storeId: claims.storeId,
      vendorId: claims.vendorId,
      roleId: claims.roleId,
      sa: claims.isSuperAdmin,
    };
    const accessToken = await this.jwt.signAsync(payload, {
      secret: this.config.get<string>('jwt.accessSecret'),
      expiresIn: this.config.get<string>('jwt.accessTtl') ?? '3600s',
    } as JwtSignOptions);

    const refreshRaw = randomUUID() + randomUUID();
    const refreshToken = await this.jwt.signAsync(
      { sub: actorId, type: claims.type, jti: refreshRaw },
      {
        secret: this.config.get<string>('jwt.refreshSecret'),
        expiresIn: this.config.get<string>('jwt.refreshTtl') ?? '30d',
      } as JwtSignOptions,
    );

    await this.prisma.refreshToken.create({
      data: {
        actorType: claims.type,
        actorId,
        customerId: claims.type === 'customer' ? actorId : null,
        lookupHash: this.lookup(refreshToken),
        tokenHash: await argon2.hash(refreshToken),
        userAgent: meta.userAgent,
        ip: meta.ip,
        expiresAt: new Date(Date.now() + this.refreshTtlMs()),
      },
    });

    return { accessToken, refreshToken };
  }

  /** Back-compat customer issue: `issue(customerId, phone, meta)`. */
  issue(
    customerId: number,
    phone: string | undefined,
    meta: IssueMeta = {},
  ): Promise<IssuedTokens> {
    return this.issueFor(customerId, { type: 'customer', phone }, meta);
  }

  /**
   * Validate a refresh token and rotate it. Returns the new token pair plus the owner's
   * actor type/id, or null if the token is invalid/revoked/expired.
   */
  async rotateToken(
    refreshToken: string,
    meta: IssueMeta = {},
  ): Promise<(IssuedTokens & { actorType: ActorType; actorId: number }) | null> {
    let decoded: { sub: number; type?: ActorType } | null = null;
    try {
      decoded = await this.jwt.verifyAsync<{ sub: number; type?: ActorType }>(
        refreshToken,
        { secret: this.config.get<string>('jwt.refreshSecret') },
      );
    } catch {
      return null;
    }
    if (!decoded) return null;
    if (await this.redis.exists(`revoked_refresh:${refreshToken}`)) return null;

    const row = await this.prisma.refreshToken.findUnique({
      where: { lookupHash: this.lookup(refreshToken) },
    });
    if (
      !row ||
      row.revokedAt ||
      row.expiresAt <= new Date() ||
      !(await argon2.verify(row.tokenHash, refreshToken))
    ) {
      return null;
    }

    await this.prisma.refreshToken.update({
      where: { id: row.id },
      data: { revokedAt: new Date() },
    });

    const actorType = row.actorType as ActorType;
    const actorId = row.actorId ?? row.customerId!;
    const claims = await this.claimsFor(actorType, actorId);
    if (!claims) return null;

    const issued = await this.issueFor(actorId, claims, meta);
    return { ...issued, actorType, actorId };
  }

  /** Back-compat customer rotate: returns just the token pair (or null). */
  async rotate(
    refreshToken: string,
    meta: IssueMeta = {},
  ): Promise<IssuedTokens | null> {
    const result = await this.rotateToken(refreshToken, meta);
    if (!result || result.actorType !== 'customer') return null;
    return { accessToken: result.accessToken, refreshToken: result.refreshToken };
  }

  /** Revoke every active refresh token of an actor (logout everywhere). */
  async revokeAllFor(actorType: ActorType, actorId: number): Promise<void> {
    await this.prisma.refreshToken.updateMany({
      where: { actorType, actorId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  /** Back-compat customer revoke. */
  revokeAll(customerId: number): Promise<void> {
    return this.revokeAllFor('customer', customerId);
  }

  // ---- internals ----

  /** Rebuild the per-actor claims when rotating (role/store may have changed). */
  private async claimsFor(
    actorType: ActorType,
    actorId: number,
  ): Promise<TokenClaims | null> {
    switch (actorType) {
      case 'customer': {
        const c = await this.prisma.customer.findUnique({
          where: { id: actorId },
          select: { phone: true, status: true },
        });
        return c && c.status ? { type: 'customer', phone: c.phone } : null;
      }
      case 'vendor': {
        const v = await this.prisma.vendor.findUnique({
          where: { id: actorId },
          select: { phone: true, status: true, deletedAt: true },
        });
        if (!v || v.deletedAt || v.status !== 'approved') return null;
        const store = await this.prisma.store.findFirst({
          where: { vendorId: actorId, deletedAt: null },
          select: { id: true },
          orderBy: { id: 'asc' },
        });
        return { type: 'vendor', phone: v.phone, storeId: store?.id };
      }
      case 'vendor_employee': {
        const e = await this.prisma.vendorEmployee.findUnique({
          where: { id: actorId },
          select: {
            phone: true,
            status: true,
            deletedAt: true,
            vendorId: true,
            storeId: true,
            vendorRoleId: true,
          },
        });
        if (!e || e.deletedAt || !e.status) return null;
        return {
          type: 'vendor_employee',
          phone: e.phone,
          vendorId: e.vendorId,
          storeId: e.storeId ?? undefined,
          roleId: e.vendorRoleId ?? undefined,
        };
      }
      case 'delivery_man': {
        const d = await this.prisma.deliveryMan.findUnique({
          where: { id: actorId },
          select: { phone: true, status: true, deletedAt: true },
        });
        if (!d || d.deletedAt || d.status !== 'approved') return null;
        return { type: 'delivery_man', phone: d.phone };
      }
      case 'admin': {
        const a = await this.prisma.admin.findUnique({
          where: { id: actorId },
          select: {
            status: true,
            deletedAt: true,
            adminRoleId: true,
            isSuperAdmin: true,
          },
        });
        if (!a || a.deletedAt || !a.status) return null;
        return {
          type: 'admin',
          roleId: a.adminRoleId ?? undefined,
          isSuperAdmin: a.isSuperAdmin,
        };
      }
      default:
        return null;
    }
  }

  private lookup(token: string): string {
    return createHash('sha256').update(token).digest('hex');
  }

  private refreshTtlMs(): number {
    // Parse "30d" / "720h" / "3600s" / plain seconds from JWT_REFRESH_TTL.
    const raw = this.config.get<string>('jwt.refreshTtl') ?? '30d';
    const m = /^(\d+)\s*([smhd])?$/.exec(raw.trim());
    if (!m) return 30 * 24 * 60 * 60 * 1000;
    const n = Number(m[1]);
    const unit = m[2] ?? 's';
    const mult =
      unit === 'd'
        ? 86_400_000
        : unit === 'h'
          ? 3_600_000
          : unit === 'm'
            ? 60_000
            : 1_000;
    return n * mult;
  }
}
