import { LocationService } from './location.service';
import { PrismaService } from '@core/prisma/prisma.service';
import { ZoneService } from '@modules/address/zone.service';

describe('LocationService', () => {
  let service: LocationService;
  let prisma: any;
  let zones: { resolveZoneIds: jest.Mock };

  beforeEach(() => {
    prisma = { zone: { findMany: jest.fn() } };
    zones = { resolveZoneIds: jest.fn() };
    service = new LocationService(
      prisma as unknown as PrismaService,
      zones as unknown as ZoneService,
    );
  });

  describe('geocode', () => {
    it('returns a Google-shaped geocode envelope', async () => {
      const res = (await service.geocode(9.001234, 38.7)) as any;
      expect(res.status).toBe('OK');
      expect(res.results[0].formatted_address).toContain('9.00123');
    });
  });

  describe('getZone', () => {
    it('returns zone_id as a JSON-encoded string and zone_data as an array', async () => {
      zones.resolveZoneIds.mockResolvedValue([1, 3]);
      prisma.zone.findMany.mockResolvedValue([
        { id: 1, name: 'Zone A' },
        { id: 3, name: 'Zone C' },
      ]);
      const res = (await service.getZone(9, 38)) as any;
      expect(typeof res.zone_id).toBe('string');
      expect(JSON.parse(res.zone_id)).toEqual([1, 3]);
      expect(res.zone_data).toHaveLength(2);
      expect(res.zone_data[0]).toMatchObject({ id: 1, name: 'Zone A' });
    });

    it('returns an empty zone list when out of coverage', async () => {
      zones.resolveZoneIds.mockResolvedValue([]);
      const res = (await service.getZone(0, 0)) as any;
      expect(JSON.parse(res.zone_id)).toEqual([]);
      expect(res.zone_data).toEqual([]);
      expect(prisma.zone.findMany).not.toHaveBeenCalled();
    });
  });

  describe('searchLocation / placeDetails', () => {
    it('returns the predictions envelope', async () => {
      const res = (await service.searchLocation('cafe')) as any;
      expect(res).toEqual({ status: 'OK', predictions: [] });
    });

    it('returns the place-details envelope', async () => {
      const res = (await service.placeDetails('abc')) as any;
      expect(res.result.geometry.location).toEqual({ lat: 0, lng: 0 });
    });
  });
});
