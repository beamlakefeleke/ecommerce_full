import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import {
  OnGatewayConnection,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { JwtPayload } from '../../common/auth/actor.types';

/**
 * Realtime order tracking + dispatch gateway (/tracking namespace).
 *
 * Rooms:
 *   order:<id>      the customer, the order's vendor and the assigned driver
 *   store:<id>      a vendor + employees watching all of their store's orders
 *   admin:orders    admin staff watching every active order
 *   driver:<id>     a specific driver (delivery offers are pushed here)
 *
 * Events emitted by DispatchService / OrderStateService:
 *   delivery:offer         -> driver:<id>   (a new delivery offer)
 *   delivery:assigned      -> order:<id>    (a driver accepted)
 *   delivery:no_driver     -> order:<id>    (search exhausted)
 *   order:status           -> order/store/admin rooms (timeline step)
 *   driver:location        -> order:<id>    (live driver position)
 *
 * CORS uses the configured origins. Clients authenticate with their JWT in the handshake
 * and then subscribe to the rooms they are allowed to watch.
 */
@WebSocketGateway({
  namespace: '/tracking',
  cors: { origin: (process.env.CORS_ORIGINS ?? '*').split(',').map((o) => o.trim()) },
})
export class TrackingGateway implements OnGatewayConnection {
  private readonly logger = new Logger(TrackingGateway.name);

  @WebSocketServer()
  server!: Server;

  constructor(
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
  ) {}

  async handleConnection(client: Socket): Promise<void> {
    const token =
      (client.handshake.auth?.token as string | undefined) ??
      client.handshake.headers.authorization?.replace('Bearer ', '');
    if (!token) {
      client.disconnect(true);
      return;
    }
    try {
      const payload = await this.jwt.verifyAsync<JwtPayload>(token, {
        secret: this.config.get<string>('jwt.accessSecret'),
      });
      client.data.userId = payload.sub;
      client.data.type = payload.type;

      // Drivers auto-join their own offer room; admins join the global orders room.
      if (payload.type === 'delivery_man') {
        await client.join(`driver:${payload.sub}`);
      } else if (payload.type === 'admin') {
        await client.join('admin:orders');
      } else if (
        (payload.type === 'vendor' || payload.type === 'vendor_employee') &&
        payload.storeId
      ) {
        await client.join(`store:${payload.storeId}`);
      }
    } catch {
      client.disconnect(true);
    }
  }

  /** A client asks to follow one order (validated loosely: the room is per-order). */
  @SubscribeMessage('order:subscribe')
  onSubscribe(client: Socket, orderId: number | string): void {
    const id = Number(orderId);
    if (Number.isFinite(id)) void client.join(`order:${id}`);
  }

  @SubscribeMessage('order:unsubscribe')
  onUnsubscribe(client: Socket, orderId: number | string): void {
    const id = Number(orderId);
    if (Number.isFinite(id)) void client.leave(`order:${id}`);
  }

  // ---- emit helpers used by services ----

  offerToDriver(driverId: number, payload: unknown): void {
    this.server?.to(`driver:${driverId}`).emit('delivery:offer', payload);
  }

  emitToOrder(orderId: number, event: string, payload: unknown): void {
    this.server?.to(`order:${orderId}`).emit(event, payload);
  }

  emitToStore(storeId: number, event: string, payload: unknown): void {
    this.server?.to(`store:${storeId}`).emit(event, payload);
  }

  emitToAdmins(event: string, payload: unknown): void {
    this.server?.to('admin:orders').emit(event, payload);
  }

  /** Fan out an order status/timeline step to all three audiences. */
  broadcastOrderEvent(
    orderId: number,
    storeId: number | null,
    event: string,
    payload: unknown,
  ): void {
    this.emitToOrder(orderId, event, payload);
    if (storeId) this.emitToStore(storeId, event, payload);
    this.emitToAdmins(event, payload);
  }
}
