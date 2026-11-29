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
import { JwtPayload } from '../../common/auth/jwt.strategy';

/**
 * Realtime chat gateway. Customers join a private room `customer:<id>`; when a message is
 * persisted, ChatService emits `message:new` to that room so open clients update live.
 *
 * Scales across instances via the Redis adapter (wired in main.ts). The socket handshake
 * carries the JWT as `auth.token` or the `Authorization` header; invalid tokens are
 * disconnected.
 */
@WebSocketGateway({ cors: { origin: '*' }, namespace: '/chat' })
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
      client.data.customerId = payload.sub;
      await client.join(`customer:${payload.sub}`);
    } catch {
      client.disconnect(true);
    }
  }

  handleDisconnect(client: Socket): void {
    this.logger.debug(`socket disconnected: ${client.id}`);
  }

  /** Push a newly-persisted message to the recipient customer's room. */
  emitNewMessage(customerId: number, payload: unknown): void {
    this.server?.to(`customer:${customerId}`).emit('message:new', payload);
  }
}
