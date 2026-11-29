import { BannerService } from './banner.service';
import { PrismaService } from '@core/prisma/prisma.service';
import { RedisService } from '@core/redis/redis.service';
import { ZoneContext } from '@common/context/zone-context';

const ctx: ZoneContext = {
  zoneIds: [1, 2],
  moduleId: 3,
  latitude: null,
  longitude: null,
  localization: 'en',
};

describe('BannerService', () => {
  let service: BannerService;
  let prisma: any;
  let redis: { get: jest.Mock; set: jest.Mock };

  beforeEach(() => {
    prisma = {
      banner: { findMany: jest.fn() },
      otherBanner: { findMany: jest.fn() },
      promotionalBannerConfig: { findFirst: jest.fn() },
    };
    // cache miss by default
    redis = { get: jest.fn().mockResolvedValue(null), set: jest.fn() };
    service = new BannerService(
      prisma as unknown as PrismaService,
      redis as unknown as RedisService,
    );
  });

  describe('getBanners', () => {
    it('returns { campaigns, banners } with store/item nulled and filters by zone/module', async () => {
      prisma.banner.findMany.mockResolvedValue([
        { id: 1, title: 'A', type: 'default', image: 'a.png', link: null },
      ]);
      const res = await service.getBanners(ctx, false);
      expect(res).toHaveProperty('campaigns', []);
      expect(res.banners[0]).toMatchObject({
        id: 1,
        type: 'default',
        store: null,
        item: null,
      });
      const where = prisma.banner.findMany.mock.calls[0][0].where;
      expect(where.moduleId).toBe(3);
      expect(where.isTaxi).toBe(false);
      expect(where.featured).toBe(false);
    });

    it('queries the featured subset when featured=true', async () => {
      prisma.banner.findMany.mockResolvedValue([]);
      await service.getBanners(ctx, true);
      expect(prisma.banner.findMany.mock.calls[0][0].where.featured).toBe(true);
    });

    it('serves from cache when present', async () => {
      redis.get.mockResolvedValue(
        JSON.stringify({ campaigns: [], banners: [{ id: 9 }] }),
      );
      const res = await service.getBanners(ctx, false);
      expect(res.banners[0]).toEqual({ id: 9 });
      expect(prisma.banner.findMany).not.toHaveBeenCalled();
    });
  });

  describe('getTaxiBanners', () => {
    it('filters isTaxi=true', async () => {
      prisma.banner.findMany.mockResolvedValue([]);
      await service.getTaxiBanners(ctx);
      expect(prisma.banner.findMany.mock.calls[0][0].where.isTaxi).toBe(true);
    });
  });

  describe('getOtherBanners', () => {
    it('returns the superset keys for both client parsers', async () => {
      prisma.promotionalBannerConfig.findFirst.mockResolvedValue({
        promotionalBannerUrl: 'promo.png',
        basicSectionNearby: 'nearby.png',
        bottomSectionBanner: 'bottom.png',
      });
      prisma.otherBanner.findMany.mockResolvedValue([
        { id: 1, moduleId: 3, key: 'why', value: 'v.png', type: 'why', status: 1 },
      ]);
      const res = await service.getOtherBanners(ctx);
      expect(res).toMatchObject({
        promotional_banner_url: 'promo.png',
        basic_section_nearby: 'nearby.png',
        bottom_section_banner: 'bottom.png',
      });
      expect((res.banners as unknown[])[0]).toMatchObject({
        key: 'why',
        value: 'v.png',
      });
    });
  });
});
