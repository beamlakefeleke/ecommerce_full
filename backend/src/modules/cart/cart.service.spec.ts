import {
  BadRequestException,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { CartService } from './cart.service';
import { PrismaService } from '@core/prisma/prisma.service';

describe('CartService', () => {
  let service: CartService;
  let prisma: any;

  const row = {
    id: 1,
    customerId: 7,
    guestId: null,
    moduleId: 3,
    itemId: 10,
    itemCampaignId: null,
    itemType: 'food',
    model: 'Item',
    price: new Prisma.Decimal('12.50'),
    quantity: 2,
    variant: null,
    variation: [],
    addOnIds: [1],
    addOnQtys: [2],
    addOns: [],
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  beforeEach(() => {
    prisma = {
      cartItem: {
        findMany: jest.fn().mockResolvedValue([row]),
        findFirst: jest.fn(),
        create: jest.fn().mockResolvedValue(row),
        update: jest.fn().mockResolvedValue(row),
        delete: jest.fn(),
        deleteMany: jest.fn().mockResolvedValue({ count: 2 }),
      },
    };
    service = new CartService(prisma as unknown as PrismaService);
  });

  describe('list', () => {
    it('serializes to OnlineCartModel wire keys', async () => {
      const res = await service.list({ customerId: 7 });
      expect(res[0]).toMatchObject({
        id: 1,
        user_id: 7,
        module_id: 3,
        item_id: 10,
        is_guest: false,
        add_on_ids: [1],
        add_on_qtys: [2],
        price: 12.5,
        quantity: 2,
        item: null,
      });
    });

    it('requires a customer or guest owner', async () => {
      await expect(service.list({})).rejects.toBeInstanceOf(
        BadRequestException,
      );
    });

    it('flags is_guest when owned by a guest', async () => {
      prisma.cartItem.findMany.mockResolvedValue([
        { ...row, customerId: null, guestId: 'g1' },
      ]);
      const res = await service.list({ guestId: 'g1' });
      expect((res[0] as any).is_guest).toBe(true);
    });
  });

  describe('add', () => {
    it('creates a line and returns the full list', async () => {
      const res = await service.add(
        { customerId: 7 },
        { price: '12.50', quantity: 2, item_id: 10 } as any,
      );
      expect(prisma.cartItem.create).toHaveBeenCalled();
      expect(res).toHaveLength(1);
    });
  });

  describe('update', () => {
    it('requires cart_id', async () => {
      await expect(
        service.update({ customerId: 7 }, { price: '1', quantity: 1 } as any),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('404s when the line is not the owner’s', async () => {
      prisma.cartItem.findFirst.mockResolvedValue(null);
      await expect(
        service.update(
          { customerId: 7 },
          { cart_id: 99, price: '1', quantity: 1 } as any,
        ),
      ).rejects.toBeInstanceOf(NotFoundException);
    });
  });

  describe('updateQuantity / removeItem', () => {
    it('patches price/quantity on an owned line', async () => {
      prisma.cartItem.findFirst.mockResolvedValue(row);
      const res = await service.updateQuantity({ customerId: 7 }, 1, {
        price: 9,
        quantity: 3,
      } as any);
      expect(res.message).toContain('updated');
    });

    it('404s removing an unowned line', async () => {
      prisma.cartItem.findFirst.mockResolvedValue(null);
      await expect(
        service.removeItem({ customerId: 7 }, 5),
      ).rejects.toBeInstanceOf(NotFoundException);
    });
  });

  describe('clear', () => {
    it('deletes all owner lines', async () => {
      const res = await service.clear({ customerId: 7 });
      expect(prisma.cartItem.deleteMany).toHaveBeenCalled();
      expect(res.message).toContain('cleared');
    });
  });
});
