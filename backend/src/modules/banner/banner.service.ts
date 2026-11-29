import { Injectable } from '@nestjs/common';
import { Banner, OtherBanner } from '@prisma/client';
import { PrismaService } from '../../core/prisma/prisma.service';
import { RedisService } from '../../core/redis/redis.service';
import { ZoneContext } from '../../common/context/zone-context';
import { itemToWire } from '../item/item.serializer';
import { storeToWire } from '../store/store.serializer';

const CACHE_TTL = 300; // banners change rarely; 5-minute read cache

/**
 * Banner business logic. Reproduces the five banner payloads the Flutter client reads:
 *   GET /banners            -> { campaigns: [], banners: [...] }
 *   GET /banners?featured=1 -> same shape, featured only
 *   GET /banners/taxi       -> same shape, taxi banners
 *   GET /other-banners      -> superset: { promotional_banner_url, basic_section_nearby,
 *                                          bottom_section_banner, banners: [...] }
 *
 * Listings are filtered by the request's moduleId/zoneId (from the client headers) and
 * cached in Redis with a short TTL.
 */
@Injectable()
export class BannerService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
  ) {}

  // The client's Banner.fromJson reads: id,title,type,image,link,store,item.
  // store/item are embedded objects; until those modules exist they are null and only
  // the linkage ids drive the client's navigation fallback (link/type).
  private bannerToWire(
    b: Banner,
    storeMap: Map<number, Record<string, unknown>>,
    itemMap: Map<number, Record<string, unknown>>,
  ): Record<string, unknown> {
    return {
      id: b.id,
      title: b.title,
      type: b.type,
      image: b.image,
      link: b.link,
      store: b.storeId != null ? (storeMap.get(b.storeId) ?? null) : null,
      item: b.itemId != null ? (itemMap.get(b.itemId) ?? null) : null,
    };
  }

  private async resolveEmbeds(banners: Banner[]): Promise<{
    storeMap: Map<number, Record<string, unknown>>;
    itemMap: Map<number, Record<string, unknown>>;
  }> {
    const storeIds = banners
      .map((b) => b.storeId)
      .filter((id): id is number => id != null);
    const itemIds = banners
      .map((b) => b.itemId)
      .filter((id): id is number => id != null);
    const [stores, items] = await Promise.all([
      storeIds.length
        ? this.prisma.store.findMany({
            where: { id: { in: storeIds } },
            include: { discounts: { take: 1 }, schedules: true },
          })
        : Promise.resolve([]),
      itemIds.length
        ? this.prisma.item.findMany({ where: { id: { in: itemIds } } })
        : Promise.resolve([]),
    ]);
    return {
      storeMap: new Map(stores.map((s) => [s.id, storeToWire(s)])),
      itemMap: new Map(items.map((i) => [i.id, itemToWire(i)])),
    };
  }

  private otherToWire(b: OtherBanner): Record<string, unknown> {
    return {
      id: b.id,
      module_id: b.moduleId,
      key: b.key,
      value: b.value,
      type: b.type,
      status: b.status,
      created_at: b.createdAt,
      updated_at: b.updatedAt,
    };
  }

  private cacheKey(kind: string, ctx: ZoneContext): string {
    const zone = ctx.zoneIds.length ? ctx.zoneIds.join('-') : 'all';
    return `cache:banner:${kind}:m${ctx.moduleId ?? 'all'}:z${zone}`;
  }

  private async cached<T>(key: string, build: () => Promise<T>): Promise<T> {
    const hit = await this.redis.get(key);
    if (hit) {
      return JSON.parse(hit) as T;
    }
    const value = await build();
    await this.redis.set(key, JSON.stringify(value), CACHE_TTL);
    return value;
  }

  private zoneFilter(ctx: ZoneContext) {
    return {
      status: true,
      ...(ctx.moduleId != null ? { moduleId: ctx.moduleId } : {}),
      ...(ctx.zoneIds.length
        ? { OR: [{ zoneId: null }, { zoneId: { in: ctx.zoneIds } }] }
        : {}),
    };
  }

  // GET /banners  (featured toggles the featured-only subset)
  async getBanners(
    ctx: ZoneContext,
    featured = false,
  ): Promise<{ campaigns: unknown[]; banners: unknown[] }> {
    return this.cached(
      this.cacheKey(featured ? 'featured' : 'main', ctx),
      async () => {
        const banners = await this.prisma.banner.findMany({
          where: { ...this.zoneFilter(ctx), isTaxi: false, featured },
          orderBy: { position: 'asc' },
        });
        const { storeMap, itemMap } = await this.resolveEmbeds(banners);
        return {
          campaigns: [], // populated once the campaign module exists
          banners: banners.map((b) => this.bannerToWire(b, storeMap, itemMap)),
        };
      },
    );
  }

  // GET /banners/taxi
  async getTaxiBanners(
    ctx: ZoneContext,
  ): Promise<{ campaigns: unknown[]; banners: unknown[] }> {
    return this.cached(this.cacheKey('taxi', ctx), async () => {
      const banners = await this.prisma.banner.findMany({
        where: { ...this.zoneFilter(ctx), isTaxi: true },
        orderBy: { position: 'asc' },
      });
      const { storeMap, itemMap } = await this.resolveEmbeds(banners);
      return {
        campaigns: [],
        banners: banners.map((b) => this.bannerToWire(b, storeMap, itemMap)),
      };
    });
  }

  // GET /other-banners — superset body for both parser shapes on the client.
  async getOtherBanners(ctx: ZoneContext): Promise<Record<string, unknown>> {
    return this.cached(this.cacheKey('other', ctx), async () => {
      const [config, others] = await Promise.all([
        this.prisma.promotionalBannerConfig.findFirst({
          orderBy: { id: 'asc' },
        }),
        this.prisma.otherBanner.findMany({
          where: {
            status: 1,
            ...(ctx.moduleId != null ? { moduleId: ctx.moduleId } : {}),
          },
          orderBy: { id: 'asc' },
        }),
      ]);
      return {
        promotional_banner_url: config?.promotionalBannerUrl ?? null,
        basic_section_nearby: config?.basicSectionNearby ?? null,
        bottom_section_banner: config?.bottomSectionBanner ?? null,
        banners: others.map((b) => this.otherToWire(b)),
      };
    });
  }
}
