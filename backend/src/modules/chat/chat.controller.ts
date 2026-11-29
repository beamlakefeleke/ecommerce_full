import {
  Body,
  Controller,
  DefaultValuePipe,
  Get,
  ParseIntPipe,
  Post,
  Query,
  UploadedFiles,
  UseInterceptors,
} from '@nestjs/common';
import { FilesInterceptor } from '@nestjs/platform-express';
import {
  ApiBearerAuth,
  ApiConsumes,
  ApiOperation,
  ApiQuery,
  ApiTags,
} from '@nestjs/swagger';
import { diskStorage } from 'multer';
import { extname } from 'path';
import { randomUUID } from 'crypto';
import { CurrentUser } from '../../common/auth/auth.decorators';
import { AuthUser } from '../../common/auth/jwt.strategy';
import { ChatService } from './chat.service';
import { SendMessageDto } from './dto/send-message.dto';

const chatStorage = diskStorage({
  destination: './uploads/chat',
  filename: (_req, file, cb) =>
    cb(null, `${randomUUID()}${extname(file.originalname)}`),
});

/**
 * Chat routes mirror the Flutter chat data source (under /api/v1, bearer-authenticated).
 *   GET  /customer/message/list
 *   GET  /customer/message/search-list
 *   GET  /customer/message/details
 *   POST /customer/message/send        (multipart; files under field `image[]`)
 */
@ApiTags('chat')
@ApiBearerAuth()
@Controller('customer/message')
export class ChatController {
  constructor(private readonly chat: ChatService) {}

  @Get('list')
  @ApiOperation({ summary: 'List the customer conversations (paginated)' })
  @ApiQuery({ name: 'offset', required: false })
  @ApiQuery({ name: 'type', required: false })
  getConversations(
    @CurrentUser() user: AuthUser,
    @Query('offset', new DefaultValuePipe(1), ParseIntPipe) offset: number,
    @Query('type', new DefaultValuePipe('all')) type: string,
  ) {
    return this.chat.getConversations(user.id, offset, type);
  }

  @Get('search-list')
  @ApiOperation({ summary: 'Search conversations by counterparty name' })
  @ApiQuery({ name: 'name', required: false })
  searchConversations(
    @CurrentUser() user: AuthUser,
    @Query('name', new DefaultValuePipe('')) name: string,
  ) {
    return this.chat.searchConversations(user.id, name);
  }

  @Get('details')
  @ApiOperation({ summary: 'Get messages of a conversation (paginated)' })
  @ApiQuery({ name: 'conversation_id', required: false })
  @ApiQuery({ name: 'admin_id', required: false })
  @ApiQuery({ name: 'vendor_id', required: false })
  @ApiQuery({ name: 'delivery_man_id', required: false })
  @ApiQuery({ name: 'offset', required: false })
  getMessages(
    @CurrentUser() user: AuthUser,
    @Query('offset', new DefaultValuePipe(1), ParseIntPipe) offset: number,
    @Query('conversation_id') conversationId?: string,
    @Query('admin_id') adminId?: string,
    @Query('vendor_id') vendorId?: string,
    @Query('delivery_man_id') deliveryManId?: string,
  ) {
    return this.chat.getMessages(user.id, offset, {
      conversationId: conversationId ? Number(conversationId) : undefined,
      adminId: adminId ? Number(adminId) : undefined,
      vendorId: vendorId ? Number(vendorId) : undefined,
      deliveryManId: deliveryManId ? Number(deliveryManId) : undefined,
    });
  }

  @Post('send')
  @ApiConsumes('multipart/form-data')
  @ApiOperation({ summary: 'Send a message (optionally with images under image[])' })
  @UseInterceptors(
    FilesInterceptor('image[]', 6, {
      storage: chatStorage,
      limits: { fileSize: 5 * 1024 * 1024 },
    }),
  )
  sendMessage(
    @CurrentUser() user: AuthUser,
    @Body() dto: SendMessageDto,
    @UploadedFiles() images: Express.Multer.File[] = [],
  ) {
    const files = (images ?? []).map((f) => `/uploads/chat/${f.filename}`);
    return this.chat.sendMessage(user.id, dto, files);
  }
}
