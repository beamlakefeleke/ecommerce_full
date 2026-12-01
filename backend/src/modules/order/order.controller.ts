import {
  Body,
  Controller,
  DefaultValuePipe,
  Get,
  ParseIntPipe,
  Post,
  Put,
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
import { CurrentUser, OptionalAuth } from '../../common/auth/auth.decorators';
import { AuthUser } from '../../common/auth/jwt.strategy';
import { OrderOwner, OrderService } from './order.service';
import {
  CancelOrderDto,
  RefundRequestDto,
  SwitchPaymentDto,
} from './dto/order-mutations.dto';

const refundStorage = diskStorage({
  destination: './uploads/refunds',
  filename: (_req, file, cb) =>
    cb(null, `${randomUUID()}${extname(file.originalname)}`),
});

/**
 * Order routes mirror the Flutter order data source (under /api/v1). Reads/mutations work
 * for a customer (bearer) or a guest (guest_id in query/body), matching the client.
 */
@ApiTags('order')
@Controller('customer/order')
export class OrderController {
  constructor(private readonly orders: OrderService) {}

  private owner(user: AuthUser | undefined, guestId?: string): OrderOwner {
    return user ? { customerId: user.id } : { guestId };
  }

  @ApiBearerAuth()
  @Get('running-orders')
  @ApiOperation({ summary: 'Running orders (paginated)' })
  @ApiQuery({ name: 'offset', required: false })
  running(
    @CurrentUser() user: AuthUser,
    @Query('offset', new DefaultValuePipe(1), ParseIntPipe) offset: number,
  ) {
    return this.orders.getRunningOrders(this.owner(user), offset);
  }

  @ApiBearerAuth()
  @Get('list')
  @ApiOperation({ summary: 'Order history (paginated)' })
  @ApiQuery({ name: 'offset', required: false })
  history(
    @CurrentUser() user: AuthUser,
    @Query('offset', new DefaultValuePipe(1), ParseIntPipe) offset: number,
  ) {
    return this.orders.getHistoryOrders(this.owner(user), offset);
  }

  @OptionalAuth()
  @Get('details')
  @ApiOperation({ summary: 'Order line-item details' })
  @ApiQuery({ name: 'order_id' })
  @ApiQuery({ name: 'guest_id', required: false })
  details(
    @CurrentUser() user: AuthUser | undefined,
    @Query('order_id', ParseIntPipe) orderId: number,
    @Query('guest_id') guestId?: string,
  ) {
    return this.orders.getOrderDetails(this.owner(user, guestId), orderId);
  }

  @OptionalAuth()
  @Get('track')
  @ApiOperation({ summary: 'Track a single order' })
  @ApiQuery({ name: 'order_id' })
  @ApiQuery({ name: 'guest_id', required: false })
  @ApiQuery({ name: 'contact_number', required: false })
  track(
    @CurrentUser() user: AuthUser | undefined,
    @Query('order_id', ParseIntPipe) orderId: number,
    @Query('guest_id') guestId?: string,
  ) {
    return this.orders.trackOrder(this.owner(user, guestId), orderId);
  }

  @OptionalAuth()
  @Get('timeline')
  @ApiOperation({ summary: 'Order progress timeline (shared status history)' })
  @ApiQuery({ name: 'order_id' })
  @ApiQuery({ name: 'guest_id', required: false })
  timeline(
    @CurrentUser() user: AuthUser | undefined,
    @Query('order_id', ParseIntPipe) orderId: number,
    @Query('guest_id') guestId?: string,
  ) {
    return this.orders.getTimeline(this.owner(user, guestId), orderId);
  }

  @OptionalAuth()
  @Get('cancellation-reasons')
  @ApiOperation({ summary: 'Order cancellation reasons' })
  cancelReasons() {
    return this.orders.getCancelReasons();
  }

  @ApiBearerAuth()
  @Get('refund-reasons')
  @ApiOperation({ summary: 'Refund reasons' })
  refundReasons() {
    return this.orders.getRefundReasons();
  }

  // Client sends POST + _method:put -> rewritten to PUT by the middleware.
  @OptionalAuth()
  @Put('cancel')
  @ApiOperation({ summary: 'Cancel an order' })
  cancel(
    @CurrentUser() user: AuthUser | undefined,
    @Body() dto: CancelOrderDto,
  ) {
    return this.orders.cancelOrder(
      this.owner(user, dto.guest_id),
      Number(dto.order_id),
      dto.reason ?? '',
    );
  }

  @OptionalAuth()
  @Put('payment-method')
  @ApiOperation({ summary: 'Switch an order to cash on delivery' })
  switchCod(
    @CurrentUser() user: AuthUser | undefined,
    @Body() dto: SwitchPaymentDto,
  ) {
    return this.orders.switchToCOD(
      this.owner(user, dto.guest_id),
      Number(dto.order_id),
    );
  }

  @OptionalAuth()
  @Post('refund-request')
  @ApiConsumes('multipart/form-data')
  @ApiOperation({ summary: 'Submit a refund request (images under image[])' })
  @UseInterceptors(
    FilesInterceptor('image[]', 6, {
      storage: refundStorage,
      limits: { fileSize: 5 * 1024 * 1024 },
    }),
  )
  refund(
    @CurrentUser() user: AuthUser | undefined,
    @Body() dto: RefundRequestDto,
    @UploadedFiles() images: Express.Multer.File[] = [],
  ) {
    const files = (images ?? []).map((f) => `/uploads/refunds/${f.filename}`);
    return this.orders.submitRefund(
      this.owner(user, dto.guest_id),
      Number(dto.order_id),
      dto.customer_reason ?? dto.customer_note ?? '',
      files,
    );
  }
}
