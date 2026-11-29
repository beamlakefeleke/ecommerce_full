import {
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { AddressService } from './address.service';
import { PrismaService } from '@core/prisma/prisma.service';
import { ZoneService } from './zone.service';

describe('AddressService', () => {
  let service: AddressService;
  let prisma: any;
  let zones: { resolveZoneIds: jest.Mock };

  beforeEach(() => {
    prisma = {
      customerAddress: {
        findMany: jest.fn(),
        findFirst: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
        delete: jest.fn(),
      },
    };
    zones = { resolveZoneIds: jest.fn() };
    service = new AddressService(
      prisma as unknown as PrismaService,
      zones as unknown as ZoneService,
    );
  });

  describe('list', () => {
    it('returns addresses under the "addresses" key in snake_case', async () => {
      prisma.customerAddress.findMany.mockResolvedValue([
        {
          id: 1,
          addressType: 'home',
          contactPersonName: 'Sam',
          contactPersonNumber: '0900',
          contactPersonEmail: 's@x.io',
          address: '12 Road',
          additionalAddress: null,
          latitude: '9.0',
          longitude: '38.7',
          zoneId: 1,
          zoneIds: [1],
          areaIds: [],
          road: '12',
          house: '3',
          floor: '1',
        },
      ]);
      const res = await service.list(7);
      expect(res.addresses).toHaveLength(1);
      expect(res.addresses[0]).toMatchObject({
        address_type: 'home',
        contact_person_name: 'Sam',
        contact_person_email: 's@x.io',
        zone_ids: [1],
      });
    });
  });

  describe('add', () => {
    it('resolves zone_ids via PostGIS and returns them', async () => {
      zones.resolveZoneIds.mockResolvedValue([3, 5]);
      prisma.customerAddress.create.mockResolvedValue({ id: 2 });
      const res = await service.add(7, {
        address: '12 Road',
        latitude: '9.0',
        longitude: '38.7',
      } as any);
      expect(res.zone_ids).toEqual([3, 5]);
      expect(prisma.customerAddress.create).toHaveBeenCalled();
    });

    it('throws "Out of coverage!" when no zone matches', async () => {
      zones.resolveZoneIds.mockResolvedValue([]);
      await expect(
        service.add(7, {
          address: 'nowhere',
          latitude: '0',
          longitude: '0',
        } as any),
      ).rejects.toBeInstanceOf(UnprocessableEntityException);
    });

    it('prefers client-supplied zone_ids over resolution', async () => {
      prisma.customerAddress.create.mockResolvedValue({ id: 2 });
      const res = await service.add(7, {
        address: 'x',
        latitude: '9',
        longitude: '38',
        zone_ids: [11],
      } as any);
      expect(res.zone_ids).toEqual([11]);
      expect(zones.resolveZoneIds).not.toHaveBeenCalled();
    });
  });

  describe('update', () => {
    it('404s when the address is not the customer’s', async () => {
      prisma.customerAddress.findFirst.mockResolvedValue(null);
      await expect(
        service.update(7, 99, {
          address: 'x',
          latitude: '9',
          longitude: '38',
        } as any),
      ).rejects.toBeInstanceOf(NotFoundException);
    });
  });

  describe('remove', () => {
    it('deletes an owned address', async () => {
      prisma.customerAddress.findFirst.mockResolvedValue({ id: 5 });
      prisma.customerAddress.delete.mockResolvedValue({ id: 5 });
      const res = await service.remove(7, 5);
      expect(res.message).toContain('deleted');
    });

    it('404s for an unknown address', async () => {
      prisma.customerAddress.findFirst.mockResolvedValue(null);
      await expect(service.remove(7, 5)).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });
  });
});
