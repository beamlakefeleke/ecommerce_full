import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../core/prisma/prisma.service';

interface ZoneRow {
  id: number;
  name: string;
  status: boolean;
  minimum_shipping_charge: string | number;
  per_km_shipping_charge: string | number;
  created_at: Date;
  updated_at: Date;
  /** GeoJSON geometry of the coverage polygon, or null. */
  geojson: string | null;
}

/**
 * Zone listing for the vendor and driver registration forms (GET /zone/list). Reproduces
 * the Flutter ZoneDataModel, including the `coordinates` object the form's map draws.
 *
 * The coverage polygon lives in a PostGIS column Prisma cannot read, so it is fetched as
 * GeoJSON via ST_AsGeoJSON and reshaped to the exact structure ZoneDataModel.Coordinates
 * parses: { type, coordinates: [[ [lat, lng], ... ]] } (the client builds
 * LatLng(coord[0], coord[1])).
 */
@Injectable()
export class ZoneListService {
  constructor(private readonly prisma: PrismaService) {}

  async list(): Promise<unknown[]> {
    const rows = await this.prisma.$queryRawUnsafe<ZoneRow[]>(
      `SELECT id, name, status,
              minimum_shipping_charge, per_km_shipping_charge,
              created_at, updated_at,
              CASE WHEN coverage IS NULL THEN NULL
                   ELSE ST_AsGeoJSON(coverage) END AS geojson
       FROM zones
       WHERE status = true
       ORDER BY id ASC`,
    );
    return rows.map((z) => this.toWire(z));
  }

  private toWire(z: ZoneRow): Record<string, unknown> {
    return {
      id: z.id,
      name: z.name,
      status: z.status ? 1 : 0,
      coordinates: this.coordinates(z.geojson),
      minimum_shipping_charge: Number(z.minimum_shipping_charge),
      per_km_shipping_charge: Number(z.per_km_shipping_charge),
      created_at: z.created_at,
      updated_at: z.updated_at,
      // Topic fields the model reads; broadcast topics are assigned by the admin later.
      restaurant_wise_topic: `zone_${z.id}_restaurant`,
      customer_wise_topic: `zone_${z.id}_customer`,
      deliveryman_wise_topic: `zone_${z.id}_delivery_man`,
    };
  }

  /**
   * GeoJSON Polygon -> the client's Coordinates shape. GeoJSON rings are [lng, lat]; the
   * client builds LatLng(coord[0], coord[1]) i.e. (lat, lng), so swap to [lat, lng].
   */
  private coordinates(geojson: string | null): Record<string, unknown> | null {
    if (!geojson) return null;
    try {
      const parsed = JSON.parse(geojson) as {
        type: string;
        coordinates: number[][][];
      };
      if (parsed.type !== 'Polygon' || !Array.isArray(parsed.coordinates)) {
        return null;
      }
      const rings = parsed.coordinates.map((ring) =>
        ring.map(([lng, lat]) => [lat, lng]),
      );
      return { type: 'Polygon', coordinates: rings };
    } catch {
      return null;
    }
  }
}
