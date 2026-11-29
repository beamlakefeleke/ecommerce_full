import { Injectable } from '@nestjs/common';
import { PrismaService } from '@core/prisma/prisma.service';
import { ZoneService } from '@modules/address/zone.service';

/**
 * Location business logic. Reproduces the Flutter location data source — four endpoints
 * that are external-map-provider proxies plus the PostGIS zone lookup:
 *   GET /config/geocode-api?lat=&lng=         -> { status, results: [{ formatted_address }] }
 *   GET /config/get-zone-id?lat=&lng=          -> { zone_id: "<json array string>", zone_data: [...] }
 *   GET /config/place-api-autocomplete?search_text= -> { status, predictions: [...] }
 *   GET /config/place-api-details?placeid=     -> { status, result: { geometry: { location } } }
 *
 * The geocode/place endpoints return the exact Google-shaped envelope the client parses.
 * A real Maps provider key can be wired in later (GEOCODE_PROVIDER_KEY) without changing
 * the contract; until then they return valid best-effort envelopes. The zone lookup is
 * fully functional via PostGIS (the shared ZoneService).
 */
@Injectable()
export class LocationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly zones: ZoneService,
  ) {}

  // GET /config/geocode-api — reverse geocode. Returns a formatted-address envelope.
  async geocode(lat: number, lng: number): Promise<Record<string, unknown>> {
    const formatted = `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
    return {
      status: 'OK',
      results: [{ formatted_address: formatted }],
    };
  }

  // GET /config/get-zone-id — zone membership via PostGIS. zone_id is a JSON-encoded
  // string on the wire (the client jsonDecodes it); zone_data is a plain array.
  async getZone(lat: number, lng: number): Promise<Record<string, unknown>> {
    const zoneIds = await this.zones.resolveZoneIds(lat, lng);
    const zones = zoneIds.length
      ? await this.prisma.zone.findMany({ where: { id: { in: zoneIds } } })
      : [];
    return {
      zone_id: JSON.stringify(zoneIds),
      zone_data: zones.map((z) => ({ id: z.id, name: z.name, modules: [] })),
    };
  }

  // GET /config/place-api-autocomplete — place search predictions envelope.
  async searchLocation(_text: string): Promise<Record<string, unknown>> {
    // External autocomplete provider not configured; return the empty-but-valid envelope
    // the client parses (status OK + empty predictions).
    return { status: 'OK', predictions: [] };
  }

  // GET /config/place-api-details — place -> lat/lng envelope.
  async placeDetails(_placeId: string): Promise<Record<string, unknown>> {
    return {
      status: 'ZERO_RESULTS',
      result: { geometry: { location: { lat: 0, lng: 0 } } },
    };
  }
}
