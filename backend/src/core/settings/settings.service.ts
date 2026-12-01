import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { RedisService } from '../redis/redis.service';

const CACHE_PREFIX = 'setting:';
const CACHE_TTL = 60;

/**
 * Typed reader for admin-editable platform settings (business_settings table). Values are
 * JSON; helpers coerce to number/boolean/string with a default. Reads are cached in Redis
 * for a short TTL and invalidated on write, so hot settings (dispatch radius, cash limit,
 * delay thresholds) do not hit the DB on every order.
 */
@Injectable()
export class SettingsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
  ) {}

  async getRaw(key: string): Promise<unknown> {
    const cached = await this.redis.get(`${CACHE_PREFIX}${key}`);
    if (cached != null) {
      try {
        return JSON.parse(cached);
      } catch {
        /* ignore and reload */
      }
    }
    const row = await this.prisma.businessSetting.findUnique({ where: { key } });
    const value = row ? row.value : null;
    await this.redis.set(
      `${CACHE_PREFIX}${key}`,
      JSON.stringify(value),
      CACHE_TTL,
    );
    return value;
  }

  async getNumber(key: string, fallback: number): Promise<number> {
    const v = await this.getRaw(key);
    const n = Number(v);
    return Number.isFinite(n) ? n : fallback;
  }

  async getBoolean(key: string, fallback: boolean): Promise<boolean> {
    const v = await this.getRaw(key);
    if (typeof v === 'boolean') return v;
    if (typeof v === 'string') return v === 'true' || v === '1';
    return fallback;
  }

  async getString(key: string, fallback: string): Promise<string> {
    const v = await this.getRaw(key);
    return typeof v === 'string' ? v : fallback;
  }

  async getObject<T>(key: string, fallback: T): Promise<T> {
    const v = await this.getRaw(key);
    return v && typeof v === 'object' ? (v as T) : fallback;
  }

  /** Upsert a setting and invalidate its cache (used by the admin settings module). */
  async set(
    key: string,
    value: unknown,
    meta: { group?: string; isPublic?: boolean; updatedById?: number } = {},
  ): Promise<void> {
    await this.prisma.businessSetting.upsert({
      where: { key },
      create: {
        key,
        group: meta.group ?? 'general',
        value: value as never,
        isPublic: meta.isPublic ?? false,
        updatedById: meta.updatedById ?? null,
      },
      update: { value: value as never, updatedById: meta.updatedById ?? null },
    });
    await this.redis.del(`${CACHE_PREFIX}${key}`);
  }
}
