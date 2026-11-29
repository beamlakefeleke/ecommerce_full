import { Inject, Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';

export const REDIS_CLIENT = 'REDIS_CLIENT';

/**
 * Thin wrapper over ioredis used for OTP storage, refresh-token revocation lists,
 * throttling, and read-through caching of hot endpoints (config, modules, listings).
 *
 * Resilient by design: if Redis is unreachable, every method degrades to a safe no-op
 * (cache miss / nothing stored) instead of throwing or flooding logs. The app keeps
 * working — caching is skipped, OTPs fall back to the DB/audit path — until Redis is back.
 */
@Injectable()
export class RedisService implements OnModuleDestroy {
  private readonly logger = new Logger(RedisService.name);
  private available = false;
  private warned = false;

  constructor(@Inject(REDIS_CLIENT) private readonly client: Redis) {
    this.client.on('ready', () => {
      this.available = true;
      this.warned = false;
      this.logger.log('Redis connected');
    });
    this.client.on('end', () => {
      this.available = false;
    });
    // Swallow connection errors (ECONNREFUSED etc.) — log once, not per retry.
    this.client.on('error', (err: Error) => {
      this.available = false;
      if (!this.warned) {
        this.warned = true;
        this.logger.warn(
          `Redis unavailable (${err.message}). Caching/OTP/throttle will degrade gracefully until it is reachable.`,
        );
      }
    });
  }

  get raw(): Redis {
    return this.client;
  }

  get isAvailable(): boolean {
    return this.available;
  }

  async set(key: string, value: string, ttlSeconds?: number): Promise<void> {
    if (!this.available) return;
    try {
      if (ttlSeconds && ttlSeconds > 0) {
        await this.client.set(key, value, 'EX', ttlSeconds);
      } else {
        await this.client.set(key, value);
      }
    } catch {
      /* degrade silently */
    }
  }

  async get(key: string): Promise<string | null> {
    if (!this.available) return null;
    try {
      return await this.client.get(key);
    } catch {
      return null;
    }
  }

  async del(key: string): Promise<void> {
    if (!this.available) return;
    try {
      await this.client.del(key);
    } catch {
      /* degrade silently */
    }
  }

  async incr(key: string, ttlSeconds?: number): Promise<number> {
    if (!this.available) return 0;
    try {
      const value = await this.client.incr(key);
      if (value === 1 && ttlSeconds && ttlSeconds > 0) {
        await this.client.expire(key, ttlSeconds);
      }
      return value;
    } catch {
      return 0;
    }
  }

  async exists(key: string): Promise<boolean> {
    if (!this.available) return false;
    try {
      return (await this.client.exists(key)) === 1;
    } catch {
      return false;
    }
  }

  onModuleDestroy(): void {
    this.client.disconnect();
  }
}

export const redisClientProvider = {
  provide: REDIS_CLIENT,
  inject: [ConfigService],
  useFactory: (config: ConfigService): Redis => {
    return new Redis({
      host: config.get<string>('redis.host'),
      port: config.get<number>('redis.port'),
      password: config.get<string>('redis.password'),
      maxRetriesPerRequest: null,
      enableOfflineQueue: false,
      lazyConnect: false,
      // Back off and cap retries so a down Redis doesn't spam connection attempts.
      retryStrategy: (times: number) => {
        if (times > 10) return null; // stop retrying after ~ a minute
        return Math.min(times * 1000, 10000);
      },
      reconnectOnError: () => false,
    });
  },
};
