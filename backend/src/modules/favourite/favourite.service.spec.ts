import { ConflictException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { FavouriteService } from './favourite.service';
import { PrismaService } from '@core/prisma/prisma.service';

describe('FavouriteService', () => {
  let service: FavouriteService;
  let prisma: any;

  beforeEach(() => {
    prisma = {
      favourite: {
        findMany: jest.fn(),
        create: jest.fn(),
        deleteMany: jest.fn(),
      },
    };
    service = new FavouriteService(prisma as unknown as PrismaService);
  });

  describe('getList', () => {
    it('groups favourites into item/store keys', async () => {
      prisma.favourite.findMany.mockResolvedValue([
        { id: 1, itemId: 10, storeId: null },
        { id: 2, itemId: null, storeId: 20 },
      ]);
      const res = await service.getList(7);
      expect(res.item).toEqual([{ id: 10 }]);
      expect(res.store).toEqual([{ id: 20 }]);
    });
  });

  describe('add', () => {
    it('adds an item favourite', async () => {
      prisma.favourite.create.mockResolvedValue({ id: 1 });
      const res = await service.add(7, 10, false);
      expect(prisma.favourite.create).toHaveBeenCalledWith({
        data: { customerId: 7, itemId: 10, storeId: null },
      });
      expect(res.message).toContain('Added');
    });

    it('adds a store favourite', async () => {
      prisma.favourite.create.mockResolvedValue({ id: 1 });
      await service.add(7, 20, true);
      expect(prisma.favourite.create).toHaveBeenCalledWith({
        data: { customerId: 7, itemId: null, storeId: 20 },
      });
    });

    it('conflicts when already favourited', async () => {
      prisma.favourite.create.mockRejectedValue(
        new Prisma.PrismaClientKnownRequestError('dup', {
          code: 'P2002',
          clientVersion: '6',
        }),
      );
      await expect(service.add(7, 10, false)).rejects.toBeInstanceOf(
        ConflictException,
      );
    });
  });

  describe('remove', () => {
    it('removes by store id when isStore', async () => {
      prisma.favourite.deleteMany.mockResolvedValue({ count: 1 });
      await service.remove(7, 20, true);
      expect(prisma.favourite.deleteMany).toHaveBeenCalledWith({
        where: { customerId: 7, storeId: 20 },
      });
    });

    it('removes by item id otherwise', async () => {
      prisma.favourite.deleteMany.mockResolvedValue({ count: 1 });
      const res = await service.remove(7, 10, false);
      expect(prisma.favourite.deleteMany).toHaveBeenCalledWith({
        where: { customerId: 7, itemId: 10 },
      });
      expect(res.message).toContain('Removed');
    });
  });

  describe('clear', () => {
    it('deletes all the customer favourites', async () => {
      prisma.favourite.deleteMany.mockResolvedValue({ count: 3 });
      await service.clear(7);
      expect(prisma.favourite.deleteMany).toHaveBeenCalledWith({
        where: { customerId: 7 },
      });
    });
  });
});
