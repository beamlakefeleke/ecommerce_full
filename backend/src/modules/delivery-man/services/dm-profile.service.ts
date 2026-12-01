import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../../core/prisma/prisma.service';
import { TrackingGateway } from '../../dispatch/tracking.gateway';

/**
 * Driver profile, online/offline toggle and live location. Recording a location updates
 * the driver's point (kept in sync to a PostGIS geography by a DB trigger) and, for any
 * order the driver is actively delivering, emits the position to that order's tracking
 * room so the customer's map moves in real time.
 */
@Injectable()
export class DmProfileService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly gateway: TrackingGateway,
  ) {}

  async getProfile(driverId: number): Promise<Record<string, unknown>> {
    const driver = await this.prisma.deliveryMan.findUnique({
      where: { id: driverId },
      include: { dmVehicle: true, wallet: true },
    });
    if (!driver) {
      throw new NotFoundException({
        message: 'Driver not found',
        errors: [{ code: 'not_found', message: 'Driver not found' }],
      });
    }
    return {
      id: driver.id,
      f_name: driver.fName,
      l_name: driver.lName,
      phone: driver.phone,
      email: driver.email,
      image: driver.image,
      status: driver.status,
      active: driver.isOnline ? 1 : 0,
      available: driver.isAvailable ? 1 : 0,
      zone_id: driver.zoneId,
      vehicle: driver.dmVehicle
        ? { id: driver.dmVehicle.id, type: driver.dmVehicle.type }
        : null,
      earning: driver.earning,
      avg_rating: driver.avgRating,
      rating_count: driver.ratingCount,
      active_order_count: driver.activeOrderCount,
      wallet_balance: driver.wallet ? Number(driver.wallet.balance) : 0,
      cash_in_hand: driver.wallet ? Number(driver.wallet.collectedCash) : 0,
    };
  }

  async setOnline(
    driverId: number,
    online: boolean,
  ): Promise<{ message: string; active: number }> {
    await this.prisma.deliveryMan.update({
      where: { id: driverId },
      data: { isOnline: online },
    });
    return { message: online ? 'You are online' : 'You are offline', active: online ? 1 : 0 };
  }

  async updateFcmToken(
    driverId: number,
    token: string | null,
  ): Promise<Record<string, unknown>> {
    await this.prisma.deliveryMan.update({
      where: { id: driverId },
      data: { cmFirebaseToken: token === '@' ? null : token },
    });
    return {};
  }

  /**
   * Record the driver's current position. Updates the live columns and the location
   * history, then pushes the point to the tracking room of each order the driver is
   * currently delivering.
   */
  async recordLocation(
    driverId: number,
    latitude: number,
    longitude: number,
    extra: { heading?: number; speed?: number; accuracy?: number } = {},
  ): Promise<Record<string, unknown>> {
    await this.prisma.deliveryMan.update({
      where: { id: driverId },
      data: { latitude, longitude, lastLocationAt: new Date() },
    });

    const activeOrders = await this.prisma.order.findMany({
      where: {
        deliveryManId: driverId,
        orderStatus: { in: ['handover', 'picked_up'] },
      },
      select: { id: true },
    });

    await this.prisma.deliveryManLocation.create({
      data: {
        deliveryManId: driverId,
        orderId: activeOrders[0]?.id ?? null,
        latitude,
        longitude,
        heading: extra.heading ?? null,
        speed: extra.speed ?? null,
        accuracy: extra.accuracy ?? null,
      },
    });

    for (const o of activeOrders) {
      this.gateway.emitToOrder(o.id, 'driver:location', {
        order_id: o.id,
        latitude,
        longitude,
        heading: extra.heading ?? null,
      });
    }
    return {};
  }

  /** GET /delivery-man/last-location?order_id= — used by the customer app's tracker. */
  async lastLocationForOrder(orderId: number): Promise<Record<string, unknown>> {
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      select: { deliveryManId: true },
    });
    if (!order?.deliveryManId) {
      return { latitude: null, longitude: null };
    }
    const driver = await this.prisma.deliveryMan.findUnique({
      where: { id: order.deliveryManId },
      select: { latitude: true, longitude: true, lastLocationAt: true },
    });
    return {
      latitude: driver?.latitude ?? null,
      longitude: driver?.longitude ?? null,
      updated_at: driver?.lastLocationAt ?? null,
    };
  }
}
