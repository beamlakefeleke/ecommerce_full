import { Prisma } from '@prisma/client';
import { FlashSaleService } from './flash-sale.service';
import { PrismaService } from '@core/prisma/prisma.service';
import { ZoneContext } from '@common/context/zone-context';

const ctx: ZoneContext = {
  zoneIds: [1],
  moduleId: 3,
  latitude: null,
  longitude: null,
  localization: 'en',
};

const sale = {
  id: 1,
  moduleId: 3,
  title: 'Mega Sale',
  isPublish: 1,
  adminDiscountPercentage: 10,
  vendorDiscountPercentage: 5,
  startDate: null,
  endDate: null,
  status: true,
  createdAt: new Date(),
  updatedAt: new Date(),
};

const product = {
  id: 100,
  flashSaleId: 1,
  itemId: 50,
  stock: 20,
  sold: 5,
  availableStock: 15,
  discountType: 'percent',
  discount: new Prisma.Decimal('10'),
  discountAmount: new Prisma.Decimal('2'),
  price: new Prisma.Decimal('20'),
  status: 1,
  createdAt: new Date(),
  updatedAt: new Date(),
};

describe('FlashSaleService', () => {
  let service: FlashSaleService;
  let prisma: any;

  beforeEach(() => {
    prisma = {
      flashSale: { findFirst: jest.fn(), findUnique: jest.fn() },
      flashSaleProduct: { findMany: jest.fn(), count: jest.fn() },
    };
    service = new FlashSaleService(prisma as unknown as PrismaService);
  });

  describe('getFlashSale', () => {
    it('returns the active sale with active_products in wire shape', async () => {
      prisma.flashSale.findFirst.mockResolvedValue(sale);
      prisma.flashSaleProduct.findMany.mockResolvedValue([product]);
      const res = (await service.getFlashSale(ctx)) as any;
      expect(res).toMatchObject({
        id: 1,
        module_id: 3,
        is_publish: 1,
        admin_discount_percentage: 10,
      });
      expect(res.active_products[0]).toMatchObject({
        item_id: 50,
        available_stock: 15,
        price: 20,
        item: null,
      });
      // active window filter applied
      expect(prisma.flashSale.findFirst.mock.calls[0][0].where.isPublish).toBe(1);
    });

    it('returns [] when no active sale', async () => {
      prisma.flashSale.findFirst.mockResolvedValue(null);
      const res = await service.getFlashSale(ctx);
      expect(res).toEqual([]);
    });
  });

  describe('getFlashSaleItems', () => {
    it('returns the paginated products envelope', async () => {
      prisma.flashSale.findUnique.mockResolvedValue(sale);
      prisma.flashSaleProduct.count.mockResolvedValue(1);
      prisma.flashSaleProduct.findMany.mockResolvedValue([product]);
      const res = await service.getFlashSaleItems(1, 1);
      expect(res).toMatchObject({ total_size: 1, limit: 10, offset: 1 });
      expect((res.products as any[])[0]).toMatchObject({ item_id: 50 });
      expect(res.flash_sale).toMatchObject({ id: 1 });
    });
  });
});
