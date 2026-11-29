import { NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { StoreService } from './store.service';
import { PrismaService } from '@core/prisma/prisma.service';
import { ZoneContext } from '@common/context/zone-context';

const ctx: ZoneContext = {
  zoneIds: [1],
  moduleId: 3,
  latitude: null,
  longitude: null,
  localization: 'en',
};

const store = {
  id: 10,
  name: 'My Store',
  phone: '0900',
  email: null,
  logo: 'logo.png',
  latitude: '9',
  longitude: '38',
  address: '12 Road',
  minimumOrder: new Prisma.Decimal('5'),
  currency: 'USD',
  freeDelivery: false,
  coverPhoto: 'cover.png',
  delivery: true,
  takeAway: true,
  scheduleOrder: false,
  avgRating: 4.2,
  tax: 5,
  ratingCount: 20,
  featured: 1,
  zoneId: 1,
  selfDeliverySystem: 0,
  posSystem: false,
  minimumShippingCharge: new Prisma.Decimal('0'),
  maximumShippingCharge: new Prisma.Decimal('0'),
  perKmShippingCharge: new Prisma.Decimal('1'),
  open: 1,
  active: true,
  deliveryTime: '30-40 min',
  categoryIds: [2],
  veg: 1,
  nonVeg: 1,
  moduleId: 3,
  orderPlaceToScheduleInterval: 0,
  vendorId: 1,
  prescriptionOrder: false,
  cutlery: false,
  slug: 'my-store',
  announcement: 0,
  announcementMessage: null,
  featuredStore: false,
  popular: 0,
  newStore: false,
  createdAt: new Date(),
  updatedAt: new Date(),
  discounts: [],
  schedules: [],
};

describe('StoreService', () => {
  let service: StoreService;
  let prisma: any;

  beforeEach(() => {
    prisma = {
      store: { findMany: jest.fn(), findFirst: jest.fn(), count: jest.fn() },
      item: { findMany: jest.fn(), count: jest.fn() },
    };
    service = new StoreService(prisma as unknown as PrismaService);
  });

  describe('getStoreList', () => {
    it('returns the paginated StoreModel envelope', async () => {
      prisma.store.count.mockResolvedValue(1);
      prisma.store.findMany.mockResolvedValue([store]);
      const res = await service.getStoreList(ctx, 'all', 1, 12);
      expect(res).toMatchObject({ total_size: 1, limit: '12', offset: 1 });
      expect((res.stores as any[])[0]).toMatchObject({
        id: 10,
        name: 'My Store',
        minimum_order: 5,
        module_id: 3,
      });
    });
  });

  describe('getPopular', () => {
    it('returns { stores: [...] } filtered by popular', async () => {
      prisma.store.findMany.mockResolvedValue([store]);
      const res = await service.getPopular(ctx);
      expect(res.stores).toHaveLength(1);
      expect(prisma.store.findMany.mock.calls[0][0].where.popular).toEqual({
        gt: 0,
      });
    });
  });

  describe('getStoreDetails', () => {
    it('resolves by id and adds total_items', async () => {
      prisma.store.findFirst.mockResolvedValue(store);
      prisma.item.count.mockResolvedValue(42);
      const res = await service.getStoreDetails('10');
      expect(res).toMatchObject({ id: 10, total_items: 42 });
    });

    it('resolves by slug', async () => {
      prisma.store.findFirst.mockResolvedValue(store);
      prisma.item.count.mockResolvedValue(0);
      await service.getStoreDetails('my-store');
      expect(prisma.store.findFirst.mock.calls[0][0].where).toEqual({
        slug: 'my-store',
      });
    });

    it('404s for a missing store', async () => {
      prisma.store.findFirst.mockResolvedValue(null);
      await expect(service.getStoreDetails('999')).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });
  });

  describe('getStoreItems', () => {
    it('returns the paginated item envelope scoped to the store', async () => {
      prisma.item.count.mockResolvedValue(1);
      prisma.item.findMany.mockResolvedValue([]);
      const res = await service.getStoreItems(10, 2, 1, 'all');
      expect(res).toMatchObject({ total_size: 1, offset: 1 });
      const where = prisma.item.findMany.mock.calls[0][0].where;
      expect(where.storeId).toBe(10);
      expect(where.categoryId).toBe(2);
    });
  });
});
