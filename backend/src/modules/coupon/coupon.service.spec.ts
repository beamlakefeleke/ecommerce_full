import { NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { CouponService } from './coupon.service';
import { PrismaService } from '@core/prisma/prisma.service';
import { ZoneContext } from '@common/context/zone-context';

const ctx: ZoneContext = {
  zoneIds: [1],
  moduleId: 3,
  latitude: null,
  longitude: null,
  localization: 'en',
};

const base = {
  id: 1,
  title: 'Save 10',
  code: 'SAVE10',
  startDate: null,
  expireDate: null,
  minPurchase: new Prisma.Decimal('100'),
  maxDiscount: new Prisma.Decimal('50'),
  discount: new Prisma.Decimal('10'),
  discountType: 'percent',
  couponType: 'default',
  limit: null as number | null,
  data: null,
  storeId: null as number | null,
  storeName: null,
  moduleId: null,
  zoneId: null,
  isTaxi: false,
  status: true,
  createdAt: new Date(),
  updatedAt: new Date(),
};

describe('CouponService', () => {
  let service: CouponService;
  let prisma: any;

  beforeEach(() => {
    prisma = {
      coupon: { findMany: jest.fn(), findFirst: jest.fn() },
      couponUsage: { findUnique: jest.fn() },
    };
    service = new CouponService(prisma as unknown as PrismaService);
  });

  describe('getCouponList', () => {
    it('returns coupons in the client wire shape', async () => {
      prisma.coupon.findMany.mockResolvedValue([base]);
      const res = await service.getCouponList(ctx);
      expect(res[0]).toMatchObject({
        id: 1,
        code: 'SAVE10',
        min_purchase: 100,
        max_discount: 50,
        discount: 10,
        discount_type: 'percent',
        coupon_type: 'default',
      });
      expect(prisma.coupon.findMany.mock.calls[0][0].where.isTaxi).toBe(false);
    });
  });

  describe('getTaxiCouponList', () => {
    it('filters isTaxi=true', async () => {
      prisma.coupon.findMany.mockResolvedValue([]);
      await service.getTaxiCouponList();
      expect(prisma.coupon.findMany.mock.calls[0][0].where.isTaxi).toBe(true);
    });
  });

  describe('applyCoupon', () => {
    it('returns the coupon when valid', async () => {
      prisma.coupon.findFirst.mockResolvedValue(base);
      const res = await service.applyCoupon('SAVE10', null, 7, false);
      expect(res).toMatchObject({ code: 'SAVE10' });
    });

    it('404s for an unknown code', async () => {
      prisma.coupon.findFirst.mockResolvedValue(null);
      await expect(
        service.applyCoupon('NOPE', null, 7, false),
      ).rejects.toBeInstanceOf(NotFoundException);
    });

    it('rejects an expired coupon', async () => {
      prisma.coupon.findFirst.mockResolvedValue({
        ...base,
        expireDate: '2000-01-01',
      });
      await expect(
        service.applyCoupon('SAVE10', null, 7, false),
      ).rejects.toBeInstanceOf(NotFoundException);
    });

    it('rejects a store-wise coupon for the wrong store', async () => {
      prisma.coupon.findFirst.mockResolvedValue({
        ...base,
        couponType: 'store_wise',
        storeId: 5,
      });
      await expect(
        service.applyCoupon('SAVE10', 99, 7, false),
      ).rejects.toBeInstanceOf(NotFoundException);
    });

    it('rejects when the per-customer usage limit is reached', async () => {
      prisma.coupon.findFirst.mockResolvedValue({ ...base, limit: 1 });
      prisma.couponUsage.findUnique.mockResolvedValue({ usedCount: 1 });
      await expect(
        service.applyCoupon('SAVE10', null, 7, false),
      ).rejects.toBeInstanceOf(NotFoundException);
    });
  });
});
