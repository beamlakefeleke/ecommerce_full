import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { Order, Prisma } from '@prisma/client';
import { PrismaService } from '../../core/prisma/prisma.service';
import { QueueService } from '../../core/queue/queue.service';
import { QUEUE_NAMES } from '../../core/queue/queue.constants';
import { SettingsService } from '../../core/settings/settings.service';
import { MessagingService } from '../messaging/messaging.service';
import { DriverSearchService } from './driver-search.service';
import { TrackingGateway } from './tracking.gateway';

export interface AvailabilityResult {
  available: boolean;
  drivers_nearby: number;
  estimated_pickup_minutes: number | null;
  message: string;
}

interface DispatchSettings {
  initialRadiusKm: number;
  radiusStepKm: number;
  maxRounds: number;
  roundTimeoutSeconds: number;
  driversPerRound: number;
  maxActiveOrders: number;
  maxCashInHand: number;
}

/**
 * Customer-requested driver dispatch. When a delivery is requested the service runs
 * search rounds (nearest eligible drivers first), offering the order to a batch each
 * round and widening the radius each time. The first driver to accept wins; if no driver
 * accepts after the last round the order's delivery_status becomes `no_driver` and the
 * customer is told (socket + push), with the option to search again.
 *
 * Round timeouts are driven by delayed BullMQ jobs (dispatch queue), processed by
 * DispatchProcessor.
 */
@Injectable()
export class DispatchService {
  private readonly logger = new Logger(DispatchService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly search: DriverSearchService,
    private readonly gateway: TrackingGateway,
    private readonly queue: QueueService,
    private readonly settings: SettingsService,
    private readonly messaging: MessagingService,
  ) {}

  // ---- availability (called before placing the order) ----

  async availability(
    storeId: number | null,
    latitude: number,
    longitude: number,
    cartWeightKg: number,
  ): Promise<AvailabilityResult> {
    const store = storeId
      ? await this.prisma.store.findUnique({ where: { id: storeId } })
      : null;

    // Stores that deliver themselves never need a driver.
    if (store && store.selfDeliverySystem === 1) {
      return {
        available: true,
        drivers_nearby: 0,
        estimated_pickup_minutes: null,
        message: 'Store delivers this order itself',
      };
    }

    const cfg = await this.loadSettings();
    const minRank = await this.vehicleRankForWeight(cartWeightKg);
    const zoneId = store?.zoneId ?? null;

    const nearby = await this.search.findNearby({
      latitude,
      longitude,
      zoneId,
      radiusKm: cfg.initialRadiusKm + cfg.radiusStepKm * (cfg.maxRounds - 1),
      minVehicleRank: minRank,
      maxCashInHand: cfg.maxCashInHand,
      isCod: false,
      maxActiveOrders: cfg.maxActiveOrders,
      excludeIds: [],
      limit: 20,
    });

    if (nearby.length === 0) {
      return {
        available: false,
        drivers_nearby: 0,
        estimated_pickup_minutes: null,
        message: 'No driver available right now',
      };
    }
    const nearestKm = nearby[0].distanceKm;
    return {
      available: true,
      drivers_nearby: nearby.length,
      estimated_pickup_minutes: Math.max(5, Math.round((nearestKm / 20) * 60)),
      message: 'Drivers available',
    };
  }

  // ---- request a driver (at placement, at vendor-confirm, or "search again") ----

  async requestForOrder(
    orderId: number,
    requestedBy: { type: string; id?: number },
  ): Promise<{ status: string; message: string }> {
    const order = await this.prisma.order.findUnique({ where: { id: orderId } });
    if (!order) {
      throw new NotFoundException({
        message: 'Order not found',
        errors: [{ code: 'not_found', message: 'Order not found' }],
      });
    }
    if (order.deliveryManId) {
      return { status: 'assigned', message: 'A driver is already assigned' };
    }
    if (order.orderType === 'take_away') {
      throw new BadRequestException({
        message: 'Take-away orders do not need a driver',
        errors: [{ code: 'order', message: 'Take-away order' }],
      });
    }

    // Close any still-searching request for this order before starting a new one.
    await this.prisma.deliveryRequest.updateMany({
      where: { orderId, status: 'searching' },
      data: { status: 'canceled', completedAt: new Date() },
    });

    const cfg = await this.loadSettings();
    const request = await this.prisma.deliveryRequest.create({
      data: {
        orderId,
        status: 'searching',
        round: 0,
        maxRounds: cfg.maxRounds,
        radiusKm: new Prisma.Decimal(cfg.initialRadiusKm),
        roundTimeoutSeconds: cfg.roundTimeoutSeconds,
        requestedByType: requestedBy.type as never,
        requestedById: requestedBy.id ?? null,
      },
    });

    await this.prisma.order.update({
      where: { id: orderId },
      data: { deliveryStatus: 'searching', deliveryRequestedAt: new Date() },
    });
    this.gateway.broadcastOrderEvent(orderId, order.storeId, 'order:status', {
      order_id: orderId,
      delivery_status: 'searching',
    });

    await this.runRound(request.id);
    return { status: 'searching', message: 'Searching for a driver' };
  }

  // ---- one search round (called initially and by the timeout processor) ----

  async runRound(requestId: number): Promise<void> {
    const request = await this.prisma.deliveryRequest.findUnique({
      where: { id: requestId },
      include: { offers: true },
    });
    if (!request || request.status !== 'searching') return;

    const order = await this.prisma.order.findUnique({
      where: { id: request.orderId },
    });
    if (!order || order.deliveryManId) return; // already assigned elsewhere

    const cfg = await this.loadSettings();
    const nextRound = request.round + 1;

    if (nextRound > request.maxRounds) {
      await this.markNoDriver(request.id, order);
      return;
    }

    // Expire the previous round's still-open offers.
    await this.prisma.deliveryOffer.updateMany({
      where: { deliveryRequestId: request.id, status: 'offered' },
      data: { status: 'expired' },
    });

    const radiusKm =
      cfg.initialRadiusKm + cfg.radiusStepKm * (nextRound - 1);
    const minRank = await this.vehicleRankForWeight(
      order.totalWeightKg ? Number(order.totalWeightKg) : 0,
    );
    const alreadyOffered = request.offers.map((o) => o.deliveryManId);

    const drivers = await this.search.findNearby({
      latitude: Number(order.latitude ?? 0),
      longitude: Number(order.longitude ?? 0),
      zoneId: order.zoneId,
      radiusKm,
      minVehicleRank: minRank,
      maxCashInHand: cfg.maxCashInHand,
      isCod: order.paymentMethod === 'cash_on_delivery',
      maxActiveOrders: cfg.maxActiveOrders,
      excludeIds: alreadyOffered,
      limit: cfg.driversPerRound,
    });

    const expiresAt = new Date(Date.now() + cfg.roundTimeoutSeconds * 1000);
    await this.prisma.deliveryRequest.update({
      where: { id: request.id },
      data: {
        round: nextRound,
        radiusKm: new Prisma.Decimal(radiusKm),
        roundExpiresAt: expiresAt,
      },
    });

    if (drivers.length === 0 && nextRound >= request.maxRounds) {
      await this.markNoDriver(request.id, order);
      return;
    }

    // Create offers and push them to each driver.
    for (const d of drivers) {
      await this.prisma.deliveryOffer.create({
        data: {
          deliveryRequestId: request.id,
          orderId: order.id,
          deliveryManId: d.id,
          round: nextRound,
          distanceKm: new Prisma.Decimal(d.distanceKm),
          status: 'offered',
          expiresAt,
        },
      });
      this.gateway.offerToDriver(d.id, {
        order_id: order.id,
        request_id: request.id,
        distance_km: d.distanceKm,
        expires_at: expiresAt,
      });
      await this.pushOffer(d.id, order.id);
    }

    // Schedule the next round after the timeout.
    await this.queue.enqueue(
      QUEUE_NAMES.DISPATCH,
      'round-timeout',
      { requestId: request.id, round: nextRound },
      { delay: cfg.roundTimeoutSeconds * 1000 },
    );
  }

  // ---- driver responds to an offer ----

  async acceptOffer(
    deliveryManId: number,
    orderId: number,
  ): Promise<{ status: string; message: string }> {
    // Atomic claim: only succeeds if the order still has no driver.
    const claimed = await this.prisma.order.updateMany({
      where: { id: orderId, deliveryManId: null },
      data: { deliveryManId, deliveryStatus: 'assigned', deliveryAssignedAt: new Date() },
    });
    if (claimed.count === 0) {
      return { status: 'taken', message: 'This order was already taken' };
    }

    const [order] = await Promise.all([
      this.prisma.order.findUnique({ where: { id: orderId } }),
      this.prisma.deliveryOffer.updateMany({
        where: { orderId, deliveryManId, status: 'offered' },
        data: { status: 'accepted', respondedAt: new Date() },
      }),
      this.prisma.deliveryOffer.updateMany({
        where: { orderId, status: 'offered', NOT: { deliveryManId } },
        data: { status: 'expired' },
      }),
      this.prisma.deliveryRequest.updateMany({
        where: { orderId, status: 'searching' },
        data: {
          status: 'assigned',
          assignedDeliveryManId: deliveryManId,
          completedAt: new Date(),
        },
      }),
      this.prisma.deliveryMan.update({
        where: { id: deliveryManId },
        data: { activeOrderCount: { increment: 1 } },
      }),
    ]);

    await this.prisma.orderStatusHistory.create({
      data: {
        orderId,
        deliveryStatus: 'assigned',
        actorType: 'delivery_man',
        actorId: deliveryManId,
        note: 'Driver assigned',
      },
    });

    const driver = await this.prisma.deliveryMan.findUnique({
      where: { id: deliveryManId },
    });
    this.gateway.broadcastOrderEvent(orderId, order?.storeId ?? null, 'delivery:assigned', {
      order_id: orderId,
      delivery_man: driver
        ? {
            id: driver.id,
            f_name: driver.fName,
            l_name: driver.lName,
            phone: driver.phone,
            image: driver.image,
            avg_rating: driver.avgRating,
          }
        : null,
    });
    return { status: 'assigned', message: 'Order accepted' };
  }

  async declineOffer(
    deliveryManId: number,
    orderId: number,
  ): Promise<{ message: string }> {
    await this.prisma.deliveryOffer.updateMany({
      where: { orderId, deliveryManId, status: 'offered' },
      data: { status: 'declined', respondedAt: new Date() },
    });
    return { message: 'Offer declined' };
  }

  // ---- no-driver outcome ----

  private async markNoDriver(requestId: number, order: Order): Promise<void> {
    await this.prisma.deliveryRequest.update({
      where: { id: requestId },
      data: {
        status: 'no_driver',
        completedAt: new Date(),
        failureReason: 'No driver accepted the order',
      },
    });
    await this.prisma.order.update({
      where: { id: order.id },
      data: { deliveryStatus: 'no_driver' },
    });
    await this.prisma.orderStatusHistory.create({
      data: {
        orderId: order.id,
        deliveryStatus: 'no_driver',
        actorType: 'system',
        note: 'No driver available',
      },
    });
    this.gateway.broadcastOrderEvent(order.id, order.storeId, 'delivery:no_driver', {
      order_id: order.id,
      message: 'No driver available',
    });
    if (order.customerId) {
      await this.messaging.sendPush({
        title: 'No driver available',
        body: 'We could not find a driver for your order. You can try again or choose pickup.',
        actorType: 'customer',
        actorId: order.customerId,
        data: { type: 'no_driver', order_id: String(order.id) },
      });
    }
  }

  // ---- helpers ----

  private async pushOffer(driverId: number, orderId: number): Promise<void> {
    await this.messaging.sendPush({
      title: 'New delivery request',
      body: 'A new order is waiting. Tap to accept.',
      actorType: 'delivery_man',
      actorId: driverId,
      data: { type: 'delivery_offer', order_id: String(orderId) },
    });
  }

  /** Smallest vehicle-class rank that can carry the given cart weight. */
  private async vehicleRankForWeight(weightKg: number): Promise<number> {
    if (!weightKg || weightKg <= 0) return 0;
    const cls = await this.prisma.vehicleClass.findFirst({
      where: {
        status: true,
        OR: [{ maxWeightKg: null }, { maxWeightKg: { gte: weightKg } }],
      },
      orderBy: { rank: 'asc' },
    });
    return cls?.rank ?? 0;
  }

  private async loadSettings(): Promise<DispatchSettings> {
    const [
      initialRadiusKm,
      radiusStepKm,
      maxRounds,
      roundTimeoutSeconds,
      driversPerRound,
      maxActiveOrders,
      maxCashInHand,
    ] = await Promise.all([
      this.settings.getNumber('dispatch.initial_radius_km', 3),
      this.settings.getNumber('dispatch.radius_step_km', 2),
      this.settings.getNumber('dispatch.max_rounds', 3),
      this.settings.getNumber('dispatch.round_timeout_seconds', 60),
      this.settings.getNumber('dispatch.drivers_per_round', 5),
      this.settings.getNumber('driver.max_active_orders', 1),
      this.settings.getNumber('driver.max_cash_in_hand', 0),
    ]);
    return {
      initialRadiusKm,
      radiusStepKm,
      maxRounds,
      roundTimeoutSeconds,
      driversPerRound,
      maxActiveOrders,
      maxCashInHand,
    };
  }
}
