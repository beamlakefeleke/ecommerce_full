import { ConflictException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Module } from '@prisma/client';
import { PrismaService } from '../../core/prisma/prisma.service';
import { RedisService } from '../../core/redis/redis.service';

const CONFIG_CACHE_KEY = 'cache:config';
const CONFIG_TTL = 300;

/**
 * Splash/bootstrap business logic. Reproduces the Flutter splash data source:
 *   GET  /config                 -> the global ConfigModel object
 *   GET  /module                 -> ModuleModel[]
 *   GET  /flutter-landing-page   -> landing content (optional)
 *   POST /newsletter/subscribe   -> { message }
 *
 * The config merges the admin-set JSON blob over defaults so every key the client's
 * ConfigModel reads is present. The `CUSTOMER_VERIFICATION` env flag is surfaced so the
 * client and the auth module agree on the verification gate.
 */
@Injectable()
export class SplashService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly config: ConfigService,
  ) {}

  private defaults(): Record<string, unknown> {
    return {
      business_name: 'addismart',
      logo: null,
      address: null,
      phone: null,
      email: null,
      country: 'US',
      currency_symbol: '$',
      currency_symbol_direction: 'left',
      customer_verification:
        this.config.get<boolean>('customerVerification') ?? false,
      schedule_order: true,
      cash_on_delivery: true,
      digital_payment: true,
      per_km_shipping_charge: 5,
      minimum_shipping_charge: 0,
      free_delivery_over: null,
      demo: false,
      maintenance_mode: false,
      timeformat: '12',
      toggle_veg_non_veg: true,
      toggle_dm_registration: true,
      toggle_store_registration: true,
      schedule_order_slot_duration: 30,
      digit_after_decimal_point: 2,
      loyalty_point_exchange_rate:
        this.config.get<number>('loyalty.pointValue') ?? 1,
      app_minimum_version_ios: 0,
      app_url_android: null,
      app_url_ios: null,
    };
  }

  async getConfig(): Promise<Record<string, unknown>> {
    const cached = await this.redis.get(CONFIG_CACHE_KEY);
    if (cached) return JSON.parse(cached) as Record<string, unknown>;

    const row = await this.prisma.appConfig.findUnique({ where: { id: 1 } });
    const stored = (row?.data as Record<string, unknown>) ?? {};
    // Stored values win over defaults; the verification flag always reflects env.
    const merged = {
      ...this.defaults(),
      ...stored,
      customer_verification:
        this.config.get<boolean>('customerVerification') ?? false,
    };
    await this.redis.set(CONFIG_CACHE_KEY, JSON.stringify(merged), CONFIG_TTL);
    return merged;
  }

  private moduleToWire(m: Module): Record<string, unknown> {
    return {
      id: m.id,
      module_name: m.moduleName,
      module_type: m.moduleType,
      thumbnail: m.thumbnail,
      icon: m.icon,
      theme_id: m.themeId,
      description: m.description,
      stores_count: 0,
      all_zone_service: m.allZoneService,
      created_at: m.createdAt,
      updated_at: m.updatedAt,
    };
  }

  async getModules(): Promise<unknown[]> {
    const rows = await this.prisma.module.findMany({
      where: { status: true },
      orderBy: { id: 'asc' },
    });
    return rows.map((m) => this.moduleToWire(m));
  }

  async getLandingPage(): Promise<Record<string, unknown>> {
    // Optional landing content; the client tolerates a minimal object.
    return { data: null };
  }

  async subscribe(email: string): Promise<{ message: string }> {
    try {
      await this.prisma.newsletterSubscription.create({ data: { email } });
    } catch {
      throw new ConflictException({
        message: 'Already subscribed',
        errors: [{ code: 'email', message: 'Already subscribed' }],
      });
    }
    return { message: 'Subscribed successfully' };
  }
}
