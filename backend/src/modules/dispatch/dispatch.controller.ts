import {
  Body,
  Controller,
  DefaultValuePipe,
  Get,
  ParseFloatPipe,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { CurrentUser, OptionalAuth } from '../../common/auth/auth.decorators';
import { AuthUser } from '../../common/auth/actor.types';
import { DispatchService } from './dispatch.service';
import { RequestDriverDto } from './dto/request-driver.dto';

/**
 * Customer-facing dispatch routes:
 *   GET  /customer/delivery/availability  -> is a driver available near the store?
 *   POST /customer/order/request-driver   -> start / retry the driver search
 *
 * The availability check lets the checkout screen show "No driver available" before the
 * customer commits; request-driver powers the "search again" action after a no_driver.
 */
@ApiTags('dispatch')
@Controller()
export class DispatchController {
  constructor(private readonly dispatch: DispatchService) {}

  @OptionalAuth()
  @Get('customer/delivery/availability')
  @ApiOperation({ summary: 'Check whether a driver is available for a delivery' })
  @ApiQuery({ name: 'store_id', required: false })
  @ApiQuery({ name: 'latitude' })
  @ApiQuery({ name: 'longitude' })
  @ApiQuery({ name: 'cart_weight', required: false })
  availability(
    @Query('latitude', ParseFloatPipe) latitude: number,
    @Query('longitude', ParseFloatPipe) longitude: number,
    @Query('cart_weight', new DefaultValuePipe(0), ParseFloatPipe)
    cartWeight: number,
    @Query('store_id') storeId?: string,
  ) {
    return this.dispatch.availability(
      storeId ? Number(storeId) : null,
      latitude,
      longitude,
      cartWeight,
    );
  }

  @OptionalAuth()
  @ApiBearerAuth()
  @Post('customer/order/request-driver')
  @ApiOperation({ summary: 'Request (or re-request) a driver for an order' })
  requestDriver(
    @CurrentUser() user: AuthUser | undefined,
    @Body() dto: RequestDriverDto,
  ) {
    return this.dispatch.requestForOrder(Number(dto.order_id), {
      type: user ? 'customer' : 'system',
      id: user?.id,
    });
  }
}
