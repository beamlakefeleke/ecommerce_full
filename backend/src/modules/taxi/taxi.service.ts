import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, Trip, Vehicle, VehicleBrand } from '@prisma/client';
import { PrismaService } from '../../core/prisma/prisma.service';
import { ZoneContext } from '../../common/context/zone-context';
import { PlaceTripDto } from './dto/place-trip.dto';

const PAGE = 10;

/**
 * Taxi-booking business logic. Reproduces the Flutter taxi data source:
 *   GET  /vehicles/top-rated/list -> VehicleModel ({ total_size, vehicles | data })
 *   GET  /vehicles/list           -> VehicleModel (filtered by trip params)
 *   GET  /vehicles/brand/list     -> BrandModel[]
 *   POST /trip/place              -> { trip_id, message }
 *   GET  /trip/list               -> TripModel (running trips)
 *   GET  /config/direction-api    -> directions envelope (polyline)
 *
 * Taxi coupons/banners are served by the coupon/banner modules (isTaxi flag);
 * place-details is served by location. direction-api returns a Google-shaped envelope.
 */
@Injectable()
export class TaxiService {
  constructor(private readonly prisma: PrismaService) {}

  private vehicleToWire(v: Vehicle): Record<string, unknown> {
    return {
      id: v.id,
      vehicle_brand_id: v.vehicleBrandId,
      vehicle_category_id: v.vehicleCategoryId,
      vehicle_model_id: v.vehicleModelId,
      name: v.name,
      engine_capacity: v.engineCapacity,
      air_condition: v.airCondition,
      transmission_type: v.transmissionType,
      fuel_type: v.fuelType,
      vin_number: v.vinNumber,
      license_plate_number: v.licensePlateNumber,
      mileage_type: v.mileageType,
      hatchbag_capacity: v.hatchbagCapacity,
      seating_capacity: v.seatingCapacity,
      license_exp_date: v.licenseExpDate,
      car_images: v.carImages ?? [],
      documents: v.documents ?? [],
      module_id: v.moduleId,
      provider_id: v.providerId,
      status: v.status,
      avg_rating: v.avgRating,
      fare: Number(v.fare),
    };
  }

  private envelope(
    vehicles: Vehicle[],
    total: number,
    offset: number,
  ): Record<string, unknown> {
    return {
      total_size: total,
      limit: PAGE,
      offset,
      vehicles: vehicles.map((v) => this.vehicleToWire(v)),
    };
  }

  private zoneWhere(ctx: ZoneContext): Prisma.VehicleWhereInput {
    return {
      status: 1,
      ...(ctx.moduleId != null ? { moduleId: ctx.moduleId } : {}),
      ...(ctx.zoneIds.length ? { zoneId: { in: ctx.zoneIds } } : {}),
    };
  }

  async getTopRated(
    ctx: ZoneContext,
    offset: number,
  ): Promise<Record<string, unknown>> {
    const where = { ...this.zoneWhere(ctx), topRated: true };
    const [total, vehicles] = await Promise.all([
      this.prisma.vehicle.count({ where }),
      this.prisma.vehicle.findMany({
        where,
        orderBy: { avgRating: 'desc' },
        skip: (offset - 1) * PAGE,
        take: PAGE,
      }),
    ]);
    return this.envelope(vehicles, total, offset);
  }

  async getVehicles(
    ctx: ZoneContext,
    offset: number,
    filters: {
      minPrice?: number;
      maxPrice?: number;
      brandId?: number;
      search?: string;
    },
  ): Promise<Record<string, unknown>> {
    const where: Prisma.VehicleWhereInput = {
      ...this.zoneWhere(ctx),
      ...(filters.brandId ? { vehicleBrandId: filters.brandId } : {}),
      ...(filters.search
        ? { name: { contains: filters.search, mode: 'insensitive' } }
        : {}),
      ...(filters.minPrice != null || filters.maxPrice != null
        ? {
            fare: {
              ...(filters.minPrice != null ? { gte: filters.minPrice } : {}),
              ...(filters.maxPrice != null ? { lte: filters.maxPrice } : {}),
            },
          }
        : {}),
    };
    const [total, vehicles] = await Promise.all([
      this.prisma.vehicle.count({ where }),
      this.prisma.vehicle.findMany({
        where,
        orderBy: { id: 'desc' },
        skip: (offset - 1) * PAGE,
        take: PAGE,
      }),
    ]);
    return this.envelope(vehicles, total, offset);
  }

  async getBrands(ctx: ZoneContext): Promise<unknown[]> {
    const rows = await this.prisma.vehicleBrand.findMany({
      where: {
        status: 1,
        ...(ctx.moduleId != null ? { moduleId: ctx.moduleId } : {}),
      },
      orderBy: { id: 'asc' },
    });
    return rows.map((b: VehicleBrand) => ({
      id: b.id,
      module_id: b.moduleId,
      name: b.name,
      logo: b.logo,
      description: b.description,
      status: b.status,
      created_at: b.createdAt,
      updated_at: b.updatedAt,
    }));
  }

  async placeTrip(
    customerId: number,
    dto: PlaceTripDto,
  ): Promise<{ trip_id: string; message: string }> {
    const vehicleId = Number(dto.vehicle_id);
    const vehicle = await this.prisma.vehicle.findUnique({
      where: { id: vehicleId },
    });
    if (!vehicle) {
      throw new NotFoundException({
        message: 'Vehicle not found',
        errors: [{ code: 'vehicle', message: 'Vehicle not found' }],
      });
    }
    const trip = await this.prisma.trip.create({
      data: {
        customerId,
        vehicleId,
        paymentMethod: dto.payment_method ?? null,
        distance: this.dec(dto.distance),
        estimatedFare: this.dec(dto.estimated_fare),
        fareCategory: dto.fare_category ?? null,
        startLatitude: dto.start_latitude ?? null,
        startLongitude: dto.start_longitude ?? null,
        endLatitude: dto.end_latitude ?? null,
        endLongitude: dto.end_longitude ?? null,
        pickupAddress: dto.pickup_address ?? null,
        destinationAddress: dto.destination_address ?? null,
        orderAmount: this.dec(dto.estimated_fare),
      },
    });
    return { trip_id: String(trip.id), message: 'Trip placed successfully' };
  }

  private tripToWire(t: Trip): Record<string, unknown> {
    return {
      id: t.id,
      user_id: t.customerId,
      vehicle_id: t.vehicleId,
      order_amount: Number(t.orderAmount),
      coupon_discount_amount: Number(t.couponDiscountAmount),
      coupon_discount_title: t.couponDiscountTitle,
      payment_status: t.paymentStatus,
      order_status: t.orderStatus,
      payment_method: t.paymentMethod,
      distance: Number(t.distance),
      estimated_fare: Number(t.estimatedFare),
      fare_category: t.fareCategory,
      start_latitude: t.startLatitude,
      start_longitude: t.startLongitude,
      end_latitude: t.endLatitude,
      end_longitude: t.endLongitude,
      pickup_address: t.pickupAddress,
      destination_address: t.destinationAddress,
      created_at: t.createdAt,
      updated_at: t.updatedAt,
    };
  }

  async getRunningTrips(
    customerId: number,
    offset: number,
  ): Promise<Record<string, unknown>> {
    const where = {
      customerId,
      orderStatus: { notIn: ['completed', 'canceled'] },
    };
    const [total, trips] = await Promise.all([
      this.prisma.trip.count({ where }),
      this.prisma.trip.findMany({
        where,
        orderBy: { id: 'desc' },
        skip: (offset - 1) * PAGE,
        take: PAGE,
      }),
    ]);
    return {
      total_size: total,
      limit: PAGE,
      offset,
      orders: trips.map((t) => this.tripToWire(t)),
    };
  }

  // GET /config/direction-api — haversine-backed directions envelope (polyline left null).
  directionApi(
    originLat: number,
    originLng: number,
    destLat: number,
    destLng: number,
  ): Record<string, unknown> {
    const meters = this.haversineMeters(originLat, originLng, destLat, destLng);
    const seconds = Math.round((meters / 1000 / 30) * 3600);
    return {
      status: 'OK',
      routes: [
        {
          legs: [
            {
              distance: { text: `${(meters / 1000).toFixed(1)} km`, value: meters },
              duration: { text: `${Math.round(seconds / 60)} mins`, value: seconds },
            },
          ],
          overview_polyline: { points: '' },
        },
      ],
    };
  }

  private haversineMeters(
    lat1: number,
    lng1: number,
    lat2: number,
    lng2: number,
  ): number {
    const toRad = (d: number) => (d * Math.PI) / 180;
    const dLat = toRad(lat2 - lat1);
    const dLng = toRad(lng2 - lng1);
    const a =
      Math.sin(dLat / 2) ** 2 +
      Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
    return Math.round(6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)) * 1000);
  }

  private dec(value?: string | null): Prisma.Decimal {
    const n = Number(value ?? 0);
    return new Prisma.Decimal(Number.isFinite(n) ? n : 0);
  }
}
