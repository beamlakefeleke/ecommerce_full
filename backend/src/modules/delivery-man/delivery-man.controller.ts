import {
  Body,
  Controller,
  DefaultValuePipe,
  Get,
  Param,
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
import { memoryStorage } from 'multer';
import { Actor } from '../../common/auth/actor.decorator';
import { CurrentUser } from '../../common/auth/auth.decorators';
import { AuthUser } from '../../common/auth/actor.types';
import { StorageService } from '../../core/storage/storage.service';
import { DmProfileService } from './services/dm-profile.service';
import { DmOrderService } from './services/dm-order.service';
import { DmWalletService } from './services/dm-wallet.service';

/**
 * Driver app endpoints. Every route is @Actor('delivery_man'); the driver id is the
 * token subject, so a driver only ever sees and acts on their own data.
 */
@ApiTags('delivery-man')
@ApiBearerAuth()
@Actor('delivery_man')
@Controller('delivery-man')
export class DeliveryManController {
  constructor(
    private readonly profile: DmProfileService,
    private readonly orders: DmOrderService,
    private readonly wallet: DmWalletService,
    private readonly storage: StorageService,
  ) {}

  // ---- profile & status ----

  @Get('profile')
  @ApiOperation({ summary: 'Driver profile' })
  getProfile(@CurrentUser() u: AuthUser) {
    return this.profile.getProfile(u.id);
  }

  @Put('update-active-status')
  @ApiOperation({ summary: 'Go online / offline' })
  setOnline(@CurrentUser() u: AuthUser, @Body('active') active: boolean) {
    return this.profile.setOnline(u.id, active);
  }

  @Put('update-fcm-token')
  @ApiOperation({ summary: 'Store/clear the push token' })
  fcm(@CurrentUser() u: AuthUser, @Body('fcm_token') token: string) {
    return this.profile.updateFcmToken(u.id, token);
  }

  @Post('record-location-data')
  @ApiOperation({ summary: 'Record the driver’s current location' })
  recordLocation(
    @CurrentUser() u: AuthUser,
    @Body()
    body: {
      latitude: number;
      longitude: number;
      heading?: number;
      speed?: number;
      accuracy?: number;
    },
  ) {
    return this.profile.recordLocation(u.id, Number(body.latitude), Number(body.longitude), {
      heading: body.heading != null ? Number(body.heading) : undefined,
      speed: body.speed != null ? Number(body.speed) : undefined,
      accuracy: body.accuracy != null ? Number(body.accuracy) : undefined,
    });
  }

  // ---- offers ----

  @Get('latest-orders')
  @ApiOperation({ summary: 'Pending delivery offers for this driver' })
  offers(@CurrentUser() u: AuthUser) {
    return this.orders.incomingOffers(u.id);
  }

  @Put('accept-order')
  @ApiOperation({ summary: 'Accept a delivery offer (first to accept wins)' })
  accept(@CurrentUser() u: AuthUser, @Body('order_id') orderId: number) {
    return this.orders.acceptOffer(u.id, Number(orderId));
  }

  @Put('decline-order')
  @ApiOperation({ summary: 'Decline a delivery offer' })
  decline(@CurrentUser() u: AuthUser, @Body('order_id') orderId: number) {
    return this.orders.declineOffer(u.id, Number(orderId));
  }

  // ---- orders ----

  @Get('current-orders')
  @ApiOperation({ summary: 'Orders the driver is delivering' })
  @ApiQuery({ name: 'offset', required: false })
  current(
    @CurrentUser() u: AuthUser,
    @Query('offset', new DefaultValuePipe(1), ParseIntPipe) offset: number,
  ) {
    return this.orders.current(u.id, offset);
  }

  @Get('all-orders')
  @ApiOperation({ summary: 'Delivery history' })
  @ApiQuery({ name: 'offset', required: false })
  historyOrders(
    @CurrentUser() u: AuthUser,
    @Query('offset', new DefaultValuePipe(1), ParseIntPipe) offset: number,
  ) {
    return this.orders.history(u.id, offset);
  }

  @Get('order-details/:id')
  @ApiOperation({ summary: 'Order details for the driver' })
  orderDetails(@CurrentUser() u: AuthUser, @Param('id', ParseIntPipe) id: number) {
    return this.orders.details(u.id, id);
  }

  @Put('update-order-status')
  @ApiOperation({ summary: 'Pick up / deliver (delivery needs OTP + proof photo)' })
  updateStatus(
    @CurrentUser() u: AuthUser,
    @Body() body: { order_id: number; status: string; otp?: string },
  ) {
    return this.orders.updateStatus(u.id, Number(body.order_id), body.status, {
      otp: body.otp,
    });
  }

  @Post('order/:id/proof')
  @ApiConsumes('multipart/form-data')
  @ApiOperation({ summary: 'Deliver with a proof photo (order_proof[]) + OTP' })
  @UseInterceptors(
    FilesInterceptor('order_proof[]', 4, {
      storage: memoryStorage(),
      limits: { fileSize: 5 * 1024 * 1024 },
    }),
  )
  async deliverWithProof(
    @CurrentUser() u: AuthUser,
    @Param('id', ParseIntPipe) id: number,
    @Body() body: { otp?: string },
    @UploadedFiles() files: Express.Multer.File[] = [],
  ) {
    const stored = await Promise.all(
      (files ?? []).map((f) =>
        this.storage.save({
          buffer: f.buffer,
          originalName: f.originalname,
          mimeType: f.mimetype,
          folder: `orders/${id}/proof`,
          visibility: 'public',
        }),
      ),
    );
    return this.orders.updateStatus(u.id, id, 'delivered', {
      otp: body.otp,
      orderProof: stored.map((s) => s.url ?? s.key),
    });
  }

  // ---- wallet ----

  @Get('wallet')
  @ApiOperation({ summary: 'Wallet, cash-in-hand and totals' })
  getWallet(@CurrentUser() u: AuthUser) {
    return this.wallet.getWallet(u.id);
  }

  @Get('earnings')
  @ApiOperation({ summary: 'Today/week earnings and delivery counts' })
  earnings(@CurrentUser() u: AuthUser) {
    return this.wallet.earnings(u.id);
  }

  @Get('wallet/transactions')
  @ApiOperation({ summary: 'Wallet ledger' })
  @ApiQuery({ name: 'offset', required: false })
  transactions(
    @CurrentUser() u: AuthUser,
    @Query('offset', new DefaultValuePipe(1), ParseIntPipe) offset: number,
  ) {
    return this.wallet.transactions(u.id, offset);
  }

  @Post('payout-accounts')
  @ApiOperation({ summary: 'Add a payout account' })
  addPayout(
    @CurrentUser() u: AuthUser,
    @Body() body: { method_id: number; details: Record<string, unknown> },
  ) {
    return this.wallet.addPayoutAccount(u.id, Number(body.method_id), body.details ?? {});
  }

  @Get('withdraw-requests')
  @ApiOperation({ summary: 'Withdrawal history' })
  @ApiQuery({ name: 'offset', required: false })
  withdrawRequests(
    @CurrentUser() u: AuthUser,
    @Query('offset', new DefaultValuePipe(1), ParseIntPipe) offset: number,
  ) {
    return this.wallet.getWithdrawRequests(u.id, offset);
  }

  @Post('withdraw-requests')
  @ApiOperation({ summary: 'Request a withdrawal' })
  requestWithdraw(
    @CurrentUser() u: AuthUser,
    @Body() body: { amount: number; payout_account_id?: number; note?: string },
  ) {
    return this.wallet.requestWithdraw(
      u.id,
      Number(body.amount),
      body.payout_account_id ? Number(body.payout_account_id) : null,
      body.note ?? null,
    );
  }
}
