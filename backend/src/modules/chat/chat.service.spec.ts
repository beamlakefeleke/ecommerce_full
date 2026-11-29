import { ChatPartyType } from '@prisma/client';
import { ChatService } from './chat.service';
import { PrismaService } from '@core/prisma/prisma.service';
import { ChatGateway } from './chat.gateway';

describe('ChatService', () => {
  let service: ChatService;
  let prisma: any;
  let gateway: { emitNewMessage: jest.Mock };

  const conv = {
    id: 1,
    senderId: 7,
    senderType: ChatPartyType.customer,
    receiverId: 20,
    receiverType: ChatPartyType.vendor,
    lastMessageId: 5,
    lastMessageTime: new Date(),
    createdAt: new Date(),
    updatedAt: new Date(),
  };
  const msg = {
    id: 5,
    conversationId: 1,
    senderId: 20,
    senderType: ChatPartyType.vendor,
    message: 'hi',
    files: ['/uploads/chat/a.png'],
    isSeen: 0,
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  beforeEach(() => {
    prisma = {
      conversation: {
        count: jest.fn().mockResolvedValue(1),
        findMany: jest.fn().mockResolvedValue([conv]),
        findFirst: jest.fn().mockResolvedValue(conv),
        findUnique: jest.fn().mockResolvedValue(conv),
        create: jest.fn().mockResolvedValue(conv),
        update: jest.fn().mockResolvedValue(conv),
      },
      chatMessage: {
        count: jest.fn().mockResolvedValue(1),
        findMany: jest.fn().mockResolvedValue([msg]),
        findUnique: jest.fn().mockResolvedValue(msg),
        create: jest.fn().mockResolvedValue({ ...msg, senderId: 7, senderType: ChatPartyType.customer }),
        update: jest.fn(),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
    };
    gateway = { emitNewMessage: jest.fn() };
    service = new ChatService(
      prisma as unknown as PrismaService,
      gateway as unknown as ChatGateway,
    );
  });

  describe('getConversations', () => {
    it('returns the paginated conversation envelope', async () => {
      const res = await service.getConversations(7, 1, 'all');
      expect(res).toMatchObject({ total_size: 1, limit: 10, offset: 1 });
      const list = res.conversations as any[];
      expect(list[0]).toMatchObject({
        id: 1,
        receiver_type: ChatPartyType.vendor,
        receiver_id: 20,
      });
    });
  });

  describe('getMessages', () => {
    it('returns the chat envelope and marks counterparty messages seen', async () => {
      const res = await service.getMessages(7, 1, { conversationId: 1 });
      expect(res).toMatchObject({ status: true, total_size: 1, limit: 10 });
      const messages = res.messages as any[];
      // `file` must be a JSON-encoded string the client can jsonDecode.
      expect(typeof messages[0].file).toBe('string');
      expect(JSON.parse(messages[0].file)).toEqual(['/uploads/chat/a.png']);
      expect(prisma.chatMessage.updateMany).toHaveBeenCalled();
    });

    it('returns an empty thread when no conversation matches', async () => {
      prisma.conversation.findFirst.mockResolvedValue(null);
      const res = await service.getMessages(7, 1, { vendorId: 999 });
      expect(res).toMatchObject({ status: false, conversation: null });
      expect(res.messages).toEqual([]);
    });
  });

  describe('sendMessage', () => {
    it('persists a message, updates last_message, and pushes over the gateway', async () => {
      const res = await service.sendMessage(
        7,
        { receiver_type: 'vendor', conversation_id: 1 } as any,
        ['/uploads/chat/b.png'],
      );
      expect(prisma.chatMessage.create).toHaveBeenCalled();
      expect(prisma.conversation.update).toHaveBeenCalled();
      expect(gateway.emitNewMessage).toHaveBeenCalledWith(7, expect.any(Object));
      expect(res).toHaveProperty('messages');
    });

    it('creates a conversation when none exists and receiver_id is given', async () => {
      prisma.conversation.findFirst.mockResolvedValueOnce(null); // send lookup
      prisma.conversation.findFirst.mockResolvedValue(conv); // subsequent reads
      await service.sendMessage(
        7,
        { receiver_type: 'vendor', receiver_id: 20 } as any,
        [],
      );
      expect(prisma.conversation.create).toHaveBeenCalled();
    });
  });
});
