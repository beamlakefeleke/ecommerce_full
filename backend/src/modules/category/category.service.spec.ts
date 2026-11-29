import { CategoryService } from './category.service';
import { PrismaService } from '@core/prisma/prisma.service';
import { RedisService } from '@core/redis/redis.service';
import { ZoneContext } from '@common/context/zone-context';

const ctx: ZoneContext = {
  zoneIds: [1],
  moduleId: 3,
  latitude: null,
  longitude: null,
  localization: 'en',
};

describe('CategoryService', () => {
  let service: CategoryService;
  let prisma: any;
  let redis: { get: jest.Mock; set: jest.Mock };

  beforeEach(() => {
    prisma = {
      category: { findMany: jest.fn() },
      customer: { update: jest.fn() },
    };
    redis = { get: jest.fn().mockResolvedValue(null), set: jest.fn() };
    service = new CategoryService(
      prisma as unknown as PrismaService,
      redis as unknown as RedisService,
    );
  });

  describe('getCategories', () => {
    it('returns snake_case category list filtered to parentId 0 + module', async () => {
      prisma.category.findMany.mockResolvedValue([
        {
          id: 1,
          name: 'Food',
          parentId: 0,
          position: 1,
          image: 'f.png',
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      ]);
      const res = await service.getCategories(ctx);
      expect(res[0]).toMatchObject({ id: 1, name: 'Food', parent_id: 0 });
      const where = prisma.category.findMany.mock.calls[0][0].where;
      expect(where.parentId).toBe(0);
      expect(where.moduleId).toBe(3);
    });

    it('serves from cache when present', async () => {
      redis.get.mockResolvedValue(JSON.stringify([{ id: 9 }]));
      const res = await service.getCategories(ctx);
      expect(res).toEqual([{ id: 9 }]);
      expect(prisma.category.findMany).not.toHaveBeenCalled();
    });
  });

  describe('getSubCategories', () => {
    it('filters by the given parentId', async () => {
      prisma.category.findMany.mockResolvedValue([]);
      await service.getSubCategories(5);
      expect(prisma.category.findMany.mock.calls[0][0].where.parentId).toBe(5);
    });
  });

  describe('getCategoryItems / getCategoryStores', () => {
    it('returns the items envelope the client expects', async () => {
      const res = await service.getCategoryItems(1, 2, 10, 'all');
      expect(res).toEqual({
        total_size: 0,
        limit: '10',
        offset: 2,
        items: [],
      });
    });

    it('returns the stores envelope the client expects', async () => {
      const res = await service.getCategoryStores(1, 1, 10, 'all');
      expect(res).toHaveProperty('stores', []);
      expect(res).toHaveProperty('total_size', 0);
    });
  });

  describe('updateInterest', () => {
    it('persists interest ids on the customer', async () => {
      prisma.customer.update.mockResolvedValue({ id: 7 });
      const res = await service.updateInterest(7, [1, 2, 3]);
      expect(prisma.customer.update).toHaveBeenCalledWith({
        where: { id: 7 },
        data: { interestCategoryIds: [1, 2, 3] },
      });
      expect(res.message).toContain('updated');
    });
  });
});
