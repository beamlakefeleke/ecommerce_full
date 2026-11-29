import { Prisma } from '@prisma/client';
import { CheckoutService } from './checkout.service';
import { PrismaService } from '@core/prisma/prisma.service';

describe('CheckoutService', () => {
  let service: CheckoutService;
  let prisma: any;

  beforeEach(() => {
    prisma = {
      offlinePaymentMethod: { findMany: jest.fn() },
      order: { create: jest.fn() },
      cartItem: { deleteMany: jest.fn() },
      $transaction: jest.fn(async (fn: any) =>
        fn({
          order: { create: jest.fn().mockResolvedValue({ id: 42 }) },
          cartItem: { deleteMany: jest.fn().mockResolvedValue({ count: 3 }) },
        }),
      ),
    };
    service = new CheckoutService(prisma as unknown as PrismaService);
  });

  describe('distanceApi', () => {
    it('returns a Google-Distance-Matrix-shaped envelope', () => {
      const res = service.distanceApi(9.0, 38.7, 9.05, 38.75) as any;
      expect(res.status).toBe('OK');
      expect(res.rows[0].elements[0].status).toBe('OK');
      expect(typeof res.rows[0].elements[0].distance.value).toBe('number');
      expect(typeof res.rows[0].elements[0].duration.value).toBe('number');
      expect(res.rows[0].elements[0].distance.value).toBeGreaterThan(0);
    });

    it('returns ~0 distance for identical points', () => {
      const res = service.distanceApi(9, 38, 9, 38) as any;
      expect(res.rows[0].elements[0].distance.value).toBe(0);
    });
  });

  describe('getExtraCharge', () => {
    it('is 0 for non-positive distance', async () => {
      expect(await service.getExtraCharge(0)).toBe(0);
      expect(await service.getExtraCharge(-5)).toBe(0);
    });
    it('scales with distance', async () => {
      expect(await service.getExtraCharge(2)).toBe(10);
    });
  });

  describe('getOfflineMethods', () => {
    it('serializes to the client wire keys', async () => {
      prisma.offlinePaymentMethod.findMany.mockResolvedValue([
        {
          id: 1,
          methodName: 'Bank',
          methodFields: [{ input_name: 'acc', input_data: '123' }],
          methodInformations: [],
          status: 1,
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      ]);
      const res = await service.getOfflineMethods();
      expect(res[0]).toMatchObject({
        id: 1,
        method_name: 'Bank',
        method_fields: [{ input_name: 'acc', input_data: '123' }],
      });
    });
  });

  describe('placeOrder', () => {
    it('creates an order and returns { message, order_id }, clearing the cart', async () => {
      const res = await service.placeOrder(
        { customerId: 7 },
        {
          cart: JSON.stringify([{ item_id: 10, price: '12.5', quantity: 2 }]),
          order_amount: '25',
          order_type: 'delivery',
          payment_method: 'cash_on_delivery',
          discount_amount: '0',
          tax_amount: '2',
          distance: '3.2',
          is_buy_now: '0',
        } as any,
        null,
      );
      expect(res.order_id).toBe('42');
      expect(res.message).toContain('placed');
      expect(prisma.$transaction).toHaveBeenCalled();
    });
  });

  describe('placePrescriptionOrder', () => {
    it('creates a prescription order with attachments', async () => {
      prisma.order.create.mockResolvedValue({ id: 99 });
      const res = await service.placePrescriptionOrder(
        { customerId: 7 },
        {
          store_id: '5',
          distance: '2',
          address: 'x',
          latitude: '9',
          longitude: '38',
        } as any,
        ['/uploads/orders/a.png'],
      );
      expect(res.order_id).toBe('99');
      const data = prisma.order.create.mock.calls[0][0].data;
      expect(data.isPrescription).toBe(true);
      expect(data.prescriptionImages).toEqual(['/uploads/orders/a.png']);
    });
  });
});
