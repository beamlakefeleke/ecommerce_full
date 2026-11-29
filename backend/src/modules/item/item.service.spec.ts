import { NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { ItemService } from './item.service';
import { PrismaService } from '@core/prisma/prisma.service';
import { ZoneContext } from '@common/context/zone-context';

const ctx: ZoneContext = {
  zoneIds: [1],
  moduleId: 3,
  latitude: null,
  longitude: null,
  localization: 'en',
};

const item = {
  id: 1,
  name: 'Burger',
  description: 'Tasty',
  image: 'b.png',
  images: [],
  categoryId: 2,
  categoryIds: [{ id: '2' }],
  variations: [],
  foodVariations: [],
  addOns: [],
  choiceOptions: [],
  price: new Prisma.Decimal('12'),
  tax: 5,
  discount: new Prisma.Decimal('2'),
  discountType: 'amount',
  availableTimeStarts: null,
  availableTimeEnds: null,
  availableDateStarts: null,
  storeId: 10,
  storeName: 'Store',
  zoneId: 1,
  storeDiscount: new Prisma.Decimal('0'),
  scheduleOrder: false,
  avgRating: 4.5,
  ratingCount: 10,
  veg: 1,
  moduleId: 3,
  moduleType: 'food',
  unitType: null,
  stock: 100,
  organic: 0,
  maximumCartQuantity: 5,
  flashSale: 0,
  createdAt: new Date(),
  updatedAt: new Date(),
};

describe('ItemService', () => {
  let service: ItemService;
  let prisma: any;

  beforeEach(() => {
    prisma = {
      item: { findMany: jest.fn(), findFirst: jest.fn(), count: jest.fn() },
      commonCondition: { findMany: jest.fn() },
    };
    service = new ItemService(prisma as unknown as PrismaService);
  });

  describe('getPopular', () => {
    it('returns items in the Flutter wire shape', async () => {
      prisma.item.findMany.mockResolvedValue([item]);
      const res = (await service.getPopular(ctx, 'all')) as any[];
      expect(res[0]).toMatchObject({
        id: 1,
        name: 'Burger',
        category_id: 2,
        price: 12,
        discount: 2,
        store_id: 10,
        avg_rating: 4.5,
        maximum_cart_quantity: 5,
      });
    });

    it('applies the veg filter', async () => {
      prisma.item.findMany.mockResolvedValue([]);
      await service.getPopular(ctx, 'veg');
      expect(prisma.item.findMany.mock.calls[0][0].where.veg).toBe(1);
    });
  });

  describe('getReviewed', () => {
    it('returns the paginated envelope', async () => {
      prisma.item.count.mockResolvedValue(1);
      prisma.item.findMany.mockResolvedValue([item]);
      const res = await service.getReviewed(ctx, 'all');
      expect(res).toMatchObject({ total_size: 1, limit: '50', offset: 1 });
      expect((res.products as any[])[0].id).toBe(1);
    });
  });

  describe('getDetails', () => {
    it('returns a single item', async () => {
      prisma.item.findFirst.mockResolvedValue(item);
      const res = await service.getDetails(1);
      expect(res).toMatchObject({ id: 1, name: 'Burger' });
    });

    it('404s for a missing item', async () => {
      prisma.item.findFirst.mockResolvedValue(null);
      await expect(service.getDetails(99)).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });
  });
});
