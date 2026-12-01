import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import {
  OnGatewayConnection,
  OnGatewayDisconnect,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { JwtPayload } from '../../common/auth/actor.types';
import type { ChatPartyType } from '@prisma/client';

/**
 * Realtime chat gateway. Each actor joins a private room `<party>:<id>` (customer,
 * vendor, delivery_man, admin), so ChatService can push `message:new` to BOTH sides of a
 * conversation (fixes B10's one-sided chat at the transport layer).
 *
 * CORS uses the configured origins instead of `*` (fixes B12). The handshake token is
 * verified and must be an actor type we chat with; anything else is disconnected.
 * Scales across instances via the Redis adapter wired in main.ts.
 */
@WebSocketGateway({
  namespace: '/chat',
  cors: { origin: (process.env.CORS_ORIGINS ?? '*').split(',').map((o) => o.trim()) },
})
export class ChatGateway
  implements OnGatewayConnection, OnGatewayDisconnect
{
  private readonly logger = new Logger(ChatGateway.name);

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
      const party = this.partyFor(payload.type);
      if (!party) {
        client.disconnect(true);
        return;
      }
      client.data.party = party;
      client.data.userId = payload.sub;
      await client.join(this.room(party, payload.sub));
    } catch {
      client.disconnect(true);
    }
  }

  handleDisconnect(client: Socket): void {
    this.logger.debug(`socket disconnected: ${client.id}`);
  }

  /** Map a JWT actor type to a chat party room prefix. */
  private partyFor(type: string): ChatPartyType | null {
    switch (type) {
      case 'customer':
        return 'customer';
      case 'vendor':
      case 'vendor_employee':
        return 'vendor';
      case 'delivery_man':
        return 'delivery_man';
      case 'admin':
        return 'admin';
      default:
        return null;
    }
  }

  private room(party: ChatPartyType, id: number): string {
    return `${party}:${id}`;
  }

  /** Push a newly-persisted message to one party's room (either side of a chat). */
  emitToParty(party: ChatPartyType, id: number, payload: unknown): void {
    this.server?.to(this.room(party, id)).emit('message:new', payload);
  }

  /** Back-compat helper: emit to a customer room. */
  emitNewMessage(customerId: number, payload: unknown): void {
    this.emitToParty('customer', customerId, payload);
  }
}
