import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../core/prisma/prisma.service';

export interface NearbyDriver {
  id: number;
  distanceKm: number;
}

interface SearchParams {
  latitude: number;
  longitude: number;
  zoneId: number | null;
  radiusKm: number;
  /** Minimum vehicle-class rank the order needs (big items need a bigger vehicle). */
  minVehicleRank: number;
  /** Driver COD cash-in-hand limit (0 = no limit). COD orders only. */
  maxCashInHand: number;
  isCod: boolean;
  /** Max orders a driver may carry at once. */
  maxActiveOrders: number;
  /** Drivers already offered this order in earlier rounds (exclude them). */
  excludeIds: number[];
  limit: number;
}

/**
 * Finds the nearest eligible, online, available, APPROVED drivers for an order using
 * PostGIS. Eligibility:
 *   - status approved, online, available, not soft-deleted,
 *   - in the order's zone (when the driver has a zone),
 *   - vehicle class big enough for the order (rank >= required),
 *   - under the active-order cap,
 *   - for COD, under the cash-in-hand limit,
 *   - within radiusKm of the pickup, nearest first.
 *
 * ST_DWithin on geography uses metres and the GiST index on delivery_men.location.
 */
@Injectable()
export class DriverSearchService {
  constructor(private readonly prisma: PrismaService) {}

  async findNearby(params: SearchParams): Promise<NearbyDriver[]> {
    const {
      latitude,
      longitude,
      zoneId,
      radiusKm,
      minVehicleRank,
      maxCashInHand,
      isCod,
      maxActiveOrders,
      excludeIds,
      limit,
    } = params;

    const radiusMeters = Math.max(100, radiusKm * 1000);
    const excludeSql = excludeIds.length
      ? `AND dm.id NOT IN (${excludeIds.map((n) => Number(n)).join(',')})`
      : '';
    const zoneSql =
      zoneId != null ? `AND (dm.zone_id IS NULL OR dm.zone_id = ${Number(zoneId)})` : '';
    const codSql =
      isCod && maxCashInHand > 0
        ? `AND COALESCE(w.collected_cash, 0) < ${Number(maxCashInHand)}`
        : '';

    const rows = await this.prisma.$queryRawUnsafe<
      { id: number; distance_m: number }[]
    >(
      `SELECT dm.id,
              ST_Distance(dm.location, ST_SetSRID(ST_MakePoint($1, $2), 4326)::geography) AS distance_m
       FROM delivery_men dm
       LEFT JOIN vehicle_classes vc ON vc.id = (
         SELECT v.vehicle_class_id FROM dm_vehicles v WHERE v.id = dm.dm_vehicle_id
       )
       LEFT JOIN delivery_man_wallets w ON w.delivery_man_id = dm.id
       WHERE dm.status = 'approved'
         AND dm.is_online = true
         AND dm.is_available = true
         AND dm.deleted_at IS NULL
         AND dm.location IS NOT NULL
         AND dm.active_order_count < ${Number(maxActiveOrders)}
         AND COALESCE(vc.rank, 0) >= ${Number(minVehicleRank)}
         AND ST_DWithin(dm.location, ST_SetSRID(ST_MakePoint($1, $2), 4326)::geography, ${radiusMeters})
         ${zoneSql}
         ${codSql}
         ${excludeSql}
       ORDER BY distance_m ASC
       LIMIT ${Number(limit)}`,
      longitude,
      latitude,
    );

    return rows.map((r) => ({
      id: r.id,
      distanceKm: Math.round((r.distance_m / 1000) * 100) / 100,
    }));
  }

  /** Count eligible drivers in a zone regardless of radius (for the availability check). */
  async countEligibleInZone(
    zoneId: number | null,
    minVehicleRank: number,
    maxActiveOrders: number,
  ): Promise<number> {
    const zoneSql =
      zoneId != null ? `AND (dm.zone_id IS NULL OR dm.zone_id = ${Number(zoneId)})` : '';
    const rows = await this.prisma.$queryRawUnsafe<{ count: bigint }[]>(
      `SELECT COUNT(*)::bigint AS count
       FROM delivery_men dm
       LEFT JOIN vehicle_classes vc ON vc.id = (
         SELECT v.vehicle_class_id FROM dm_vehicles v WHERE v.id = dm.dm_vehicle_id
       )
       WHERE dm.status = 'approved'
         AND dm.is_online = true
         AND dm.is_available = true
         AND dm.deleted_at IS NULL
         AND dm.active_order_count < ${Number(maxActiveOrders)}
         AND COALESCE(vc.rank, 0) >= ${Number(minVehicleRank)}
         ${zoneSql}`,
    );
    return rows.length ? Number(rows[0].count) : 0;
  }
}
