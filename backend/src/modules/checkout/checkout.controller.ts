import {
  Body,
  Controller,
  Get,
  ParseFloatPipe,
  Post,
  Query,
  Res,
  UploadedFile,
  UploadedFiles,
  UseInterceptors,
} from '@nestjs/common';
import { FileFieldsInterceptor, FileInterceptor } from '@nestjs/platform-express';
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
import { Response } from 'express';
import { CurrentUser, OptionalAuth, Public } from '../../common/auth/auth.decorators';
import { AuthUser } from '../../common/auth/jwt.strategy';
import { CheckoutService, OrderOwner } from './checkout.service';
import { PlaceOrderDto } from './dto/place-order.dto';
import { PrescriptionOrderDto } from './dto/prescription-order.dto';

const orderStorage = diskStorage({
  destination: './uploads/orders',
  filename: (_req, file, cb) =>
    cb(null, `${randomUUID()}${extname(file.originalname)}`),
});

@ApiTags('checkout')
@Controller()
export class CheckoutController {
  constructor(private readonly checkout: CheckoutService) {}

  private owner(user: AuthUser | undefined, guestId?: string): OrderOwner {
    return user ? { customerId: user.id } : { guestId };
  }

  // ---------------- config/pricing reads (public) ----------------

  @Public()
  @Get('config/distance-api')
  @ApiOperation({ summary: 'Distance/duration between two points (Google-shaped envelope)' })
  @ApiQuery({ name: 'origin_lat' })
  @ApiQuery({ name: 'origin_lng' })
  @ApiQuery({ name: 'destination_lat' })
  @ApiQuery({ name: 'destination_lng' })
  distanceApi(
    @Query('origin_lat', ParseFloatPipe) originLat: number,
    @Query('origin_lng', ParseFloatPipe) originLng: number,
    @Query('destination_lat', ParseFloatPipe) destLat: number,
    @Query('destination_lng', ParseFloatPipe) destLng: number,
  ) {
    return this.checkout.distanceApi(originLat, originLng, destLat, destLng);
  }

  // The client reads the raw response body as a number; return a bare JSON number.
  @Public()
  @Get('vehicle/extra_charge')
  @ApiOperation({ summary: 'Extra delivery charge for a distance (raw number)' })
  @ApiQuery({ name: 'distance' })
  async extraCharge(
    @Query('distance', ParseFloatPipe) distance: number,
    @Res() res: Response,
  ) {
    const charge = await this.checkout.getExtraCharge(distance);
    res.json(charge);
  }

  @Public()
  @Get('most-tips')
  @ApiOperation({ summary: 'Most-tapped delivery-man tip amount' })
  mostTips() {
    return this.checkout.getMostTips();
  }

  @Public()
  @Get('offline_payment_method_list')
  @ApiOperation({ summary: 'List configured offline payment methods' })
  offlineMethods() {
    return this.checkout.getOfflineMethods();
  }

  // ---------------- order placement (guest or customer) ----------------

  @OptionalAuth()
  @Post('customer/order/place')
  @ApiConsumes('multipart/form-data')
  @ApiOperation({ summary: 'Place an order' })
  @ApiQuery({ name: 'guest_id', required: false })
  @UseInterceptors(
    FileInterceptor('order_attachment', {
      storage: orderStorage,
      limits: { fileSize: 5 * 1024 * 1024 },
    }),
  )
  placeOrder(
    @CurrentUser() user: AuthUser | undefined,
    @Body() dto: PlaceOrderDto,
    @UploadedFile() attachment?: Express.Multer.File,
    @Query('guest_id') guestId?: string,
  ) {
    const owner = this.owner(user, guestId ?? dto.guest_id);
    const path = attachment ? `/uploads/orders/${attachment.filename}` : null;
    return this.checkout.placeOrder(owner, dto, path);
  }

  @OptionalAuth()
  @Post('customer/order/prescription/place')
  @ApiConsumes('multipart/form-data')
  @ApiOperation({ summary: 'Place a prescription order (images under order_attachment[])' })
  @ApiQuery({ name: 'guest_id', required: false })
  @UseInterceptors(
    FileFieldsInterceptor([{ name: 'order_attachment[]', maxCount: 6 }], {
      storage: orderStorage,
      limits: { fileSize: 5 * 1024 * 1024 },
    }),
  )
  placePrescriptionOrder(
    @CurrentUser() user: AuthUser | undefined,
    @Body() dto: PrescriptionOrderDto,
    @UploadedFiles()
    files: { 'order_attachment[]'?: Express.Multer.File[] } = {},
    @Query('guest_id') guestId?: string,
  ) {
    const owner = this.owner(user, guestId);
    const images = (files['order_attachment[]'] ?? []).map(
      (f) => `/uploads/orders/${f.filename}`,
    );
    return this.checkout.placePrescriptionOrder(owner, dto, images);
  }
}
