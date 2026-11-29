import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../core/prisma/prisma.service';

/**
 * Resolves which delivery zones a coordinate falls inside, using a PostGIS
 * point-in-polygon test. The `zones` table carries a `coverage` geometry column
 * added via raw SQL in the migration (Prisma does not model geometry directly).
 *
 * Returns the matching active zone ids, outermost listed first. An empty result
 * means the point is out of coverage (the client surfaces "Out of coverage!").
 */
@Injectable()
export class ZoneService {
  constructor(private readonly prisma: PrismaService) {}

  async resolveZoneIds(
    latitude: string | number,
    longitude: string | number,
  ): Promise<number[]> {
    const lat = Number(latitude);
    const lng = Number(longitude);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
      return [];
    }

    // ST_SetSRID(ST_MakePoint(lng, lat), 4326) — PostGIS is (x=lng, y=lat).
    const rows = await this.prisma.$queryRawUnsafe<{ id: number }[]>(
      `SELECT id FROM zones
       WHERE status = true
         AND coverage IS NOT NULL
         AND ST_Contains(coverage, ST_SetSRID(ST_MakePoint($1, $2), 4326))
       ORDER BY id ASC`,
      lng,
      lat,
    );
    return rows.map((r) => r.id);
  }
}
