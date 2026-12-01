import { Injectable, NotFoundException } from '@nestjs/common';
import {
  ChatMessage,
  ChatPartyType,
  Conversation,
  Prisma,
} from '@prisma/client';
import { PrismaService } from '../../core/prisma/prisma.service';
import { ChatGateway } from './chat.gateway';
import { SendMessageDto } from './dto/send-message.dto';

const PAGE = 10;

/**
 * Chat business logic. Reproduces the Flutter chat data source:
 *   GET  /customer/message/list?type=&offset=     -> { total_size, limit, offset, conversations }
 *   GET  /customer/message/search-list?name=      -> same shape
 *   GET  /customer/message/details?...&offset=    -> { total_size, limit, offset, status, conversation, messages }
 *   POST /customer/message/send (multipart)       -> { ..., conversation, messages }
 *
 * Counterparty profiles (vendor/admin/delivery_man) resolve to a minimal embed until
 * those modules exist; the conversation still carries receiver_type/receiver_id.
 */
@Injectable()
export class ChatService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly gateway: ChatGateway,
  ) {}

  private messageToWire(m: ChatMessage): Record<string, unknown> {
    return {
      id: m.id,
      conversation_id: m.conversationId,
      sender_id: m.senderId,
      message: m.message,
      // The client jsonDecodes `file`; send a JSON-encoded array string.
      file: JSON.stringify(m.files ?? []),
      is_seen: m.isSeen,
      created_at: m.createdAt,
      updated_at: m.updatedAt,
    };
  }

  private conversationToWire(
    c: Conversation,
    lastMessage?: ChatMessage | null,
    unread = 0,
    receiver?: Record<string, unknown> | null,
  ): Record<string, unknown> {
    return {
      id: c.id,
      sender_id: c.senderId,
      sender_type: c.senderType,
      receiver_id: c.receiverId,
      receiver_type: c.receiverType,
      unread_message_count: unread,
      last_message_id: c.lastMessageId,
      last_message_time: c.lastMessageTime,
      created_at: c.createdAt,
      updated_at: c.updatedAt,
      sender: null,
      receiver:
        receiver ??
        {
          id: c.receiverId,
          f_name: null,
          l_name: null,
          phone: null,
          email: null,
          image: null,
        },
      last_message: lastMessage ? this.messageToWire(lastMessage) : null,
    };
  }

  /**
   * Resolves the counterparty profile for a conversation (fixes B10): vendor (its store
   * name + owner), delivery man, or admin. Returns the { id, f_name, l_name, phone,
   * email, image } shape the client reads.
   */
  private async resolveReceiver(
    receiverType: ChatPartyType,
    receiverId: number,
  ): Promise<Record<string, unknown>> {
    const base = {
      id: receiverId,
      f_name: null as string | null,
      l_name: null as string | null,
      phone: null as string | null,
      email: null as string | null,
      image: null as string | null,
    };
    try {
      if (receiverType === ChatPartyType.vendor) {
        const store = await this.prisma.store.findUnique({
          where: { id: receiverId },
          include: { vendor: true },
        });
        if (store) {
          return {
            id: store.id,
            f_name: store.name,
            l_name: null,
            phone: store.phone ?? store.vendor?.phone ?? null,
            email: store.email ?? store.vendor?.email ?? null,
            image: store.logo,
          };
        }
      } else if (receiverType === ChatPartyType.delivery_man) {
        const dm = await this.prisma.deliveryMan.findUnique({
          where: { id: receiverId },
        });
        if (dm) {
          return {
            id: dm.id,
            f_name: dm.fName,
            l_name: dm.lName,
            phone: dm.phone,
            email: dm.email,
            image: dm.image,
          };
        }
      } else if (receiverType === ChatPartyType.admin) {
        return { ...base, f_name: 'Support' };
      }
    } catch {
      /* fall through to base */
    }
    return base;
  }

  private async unreadCount(
    conversationId: number,
    customerId: number,
  ): Promise<number> {
    return this.prisma.chatMessage.count({
      where: {
        conversationId,
        isSeen: 0,
        NOT: { senderId: customerId, senderType: ChatPartyType.customer },
      },
    });
  }

  async getConversations(
    customerId: number,
    offset: number,
    _type: string,
  ): Promise<Record<string, unknown>> {
    const where: Prisma.ConversationWhereInput = { senderId: customerId };
    const [total, rows] = await Promise.all([
      this.prisma.conversation.count({ where }),
      this.prisma.conversation.findMany({
        where,
        orderBy: { lastMessageTime: 'desc' },
        skip: (offset - 1) * PAGE,
        take: PAGE,
      }),
    ]);

    const conversations = await Promise.all(
      rows.map(async (c) => {
        const last = c.lastMessageId
          ? await this.prisma.chatMessage.findUnique({
              where: { id: c.lastMessageId },
            })
          : null;
        const unread = await this.unreadCount(c.id, customerId);
        const receiver = await this.resolveReceiver(c.receiverType, c.receiverId);
        return this.conversationToWire(c, last, unread, receiver);
      }),
    );

    return {
      total_size: total,
      limit: PAGE,
      offset,
      conversations,
    };
  }

  async searchConversations(
    customerId: number,
    _name: string,
  ): Promise<Record<string, unknown>> {
    // Name search targets the counterparty profile, which lives in another module.
    // Until then, return the customer's conversations (first page) in the right shape.
    return this.getConversations(customerId, 1, 'all');
  }

  async getMessages(
    customerId: number,
    offset: number,
    query: {
      conversationId?: number;
      adminId?: number;
      vendorId?: number;
      deliveryManId?: number;
    },
  ): Promise<Record<string, unknown>> {
    const conversation = await this.resolveConversation(customerId, query);
    if (!conversation) {
      return {
        total_size: 0,
        limit: PAGE,
        offset,
        status: false,
        conversation: null,
        messages: [],
      };
    }

    const where = { conversationId: conversation.id };
    const [total, messages] = await Promise.all([
      this.prisma.chatMessage.count({ where }),
      this.prisma.chatMessage.findMany({
        where,
        orderBy: { id: 'desc' },
        skip: (offset - 1) * PAGE,
        take: PAGE,
      }),
    ]);

    // Mark counterparty messages as seen when the customer opens the thread.
    await this.prisma.chatMessage.updateMany({
      where: {
        conversationId: conversation.id,
        isSeen: 0,
        NOT: { senderType: ChatPartyType.customer },
      },
      data: { isSeen: 1 },
    });

    return {
      total_size: total,
      limit: PAGE,
      offset,
      status: true,
      conversation: this.conversationToWire(
        conversation,
        null,
        0,
        await this.resolveReceiver(
          conversation.receiverType,
          conversation.receiverId,
        ),
      ),
      messages: messages.map((m) => this.messageToWire(m)),
    };
  }

  private async resolveConversation(
    customerId: number,
    query: {
      conversationId?: number;
      adminId?: number;
      vendorId?: number;
      deliveryManId?: number;
    },
  ): Promise<Conversation | null> {
    if (query.conversationId) {
      return this.prisma.conversation.findFirst({
        where: { id: query.conversationId, senderId: customerId },
      });
    }
    const { receiverType, receiverId } = this.counterparty(query);
    if (receiverId == null) return null;
    return this.prisma.conversation.findFirst({
      where: { senderId: customerId, receiverType, receiverId },
    });
  }

  private counterparty(query: {
    adminId?: number;
    vendorId?: number;
    deliveryManId?: number;
  }): { receiverType: ChatPartyType; receiverId?: number } {
    if (query.adminId != null)
      return { receiverType: ChatPartyType.admin, receiverId: query.adminId };
    if (query.vendorId != null)
      return { receiverType: ChatPartyType.vendor, receiverId: query.vendorId };
    return {
      receiverType: ChatPartyType.delivery_man,
      receiverId: query.deliveryManId,
    };
  }

  async sendMessage(
    customerId: number,
    dto: SendMessageDto,
    files: string[],
  ): Promise<Record<string, unknown>> {
    let conversation = dto.conversation_id
      ? await this.prisma.conversation.findFirst({
          where: { id: dto.conversation_id, senderId: customerId },
        })
      : await this.prisma.conversation.findFirst({
          where: {
            senderId: customerId,
            receiverType: dto.receiver_type as ChatPartyType,
            receiverId: dto.receiver_id,
          },
        });

    if (!conversation) {
      if (dto.receiver_id == null) {
        throw new NotFoundException({
          message: 'Conversation not found',
          errors: [
            { code: 'conversation', message: 'receiver_id is required' },
          ],
        });
      }
      conversation = await this.prisma.conversation.create({
        data: {
          senderId: customerId,
          senderType: ChatPartyType.customer,
          receiverId: dto.receiver_id,
          receiverType: dto.receiver_type as ChatPartyType,
        },
      });
    }

    const created = await this.prisma.chatMessage.create({
      data: {
        conversationId: conversation.id,
        senderId: customerId,
        senderType: ChatPartyType.customer,
        message: dto.message ?? '',
        files,
      },
    });
    await this.prisma.conversation.update({
      where: { id: conversation.id },
      data: { lastMessageId: created.id, lastMessageTime: created.createdAt },
    });

    // Live push to the recipient's socket room (self-echo too, so other client
    // sessions of the same customer update).
    this.gateway.emitNewMessage(customerId, this.messageToWire(created));

    // Return the first page of the thread, matching the client's send response.
    return this.getMessages(customerId, 1, { conversationId: conversation.id });
  }
}
