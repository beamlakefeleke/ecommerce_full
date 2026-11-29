import { Controller, Get, Query } from '@nestjs/common';
import { ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { CurrentUser, OptionalAuth, Public } from '../../common/auth/auth.decorators';
import { AuthUser } from '../../common/auth/jwt.strategy';
import { ZoneContext, ZoneCtx } from '../../common/context/zone-context';
import { CouponService } from './coupon.service';

/**
 * Coupon routes mirror the Flutter coupon data source (under /api/v1):
 *   GET /coupon/list
 *   GET /coupon/list/taxi
 *   GET /coupon/apply?code=&restaurant_id=
 *   GET /coupon/apply/taxi?code=&provider_id=
 * Listing is public and zone/module-scoped; applying reads the customer for the
 * per-customer usage limit (optional auth so guests can still validate).
 */
@ApiTags('coupon')
@Controller('coupon')
export class CouponController {
  constructor(private readonly coupons: CouponService) {}

  @Public()
  @Get('list')
  @ApiOperation({ summary: 'List active coupons for the active module/zone' })
  list(@ZoneCtx() ctx: ZoneContext) {
    return this.coupons.getCouponList(ctx);
  }

  @Public()
  @Get('list/taxi')
  @ApiOperation({ summary: 'List active taxi coupons' })
  taxiList() {
    return this.coupons.getTaxiCouponList();
  }

  @OptionalAuth()
  @Get('apply')
  @ApiOperation({ summary: 'Validate and return a coupon by code' })
  @ApiQuery({ name: 'code' })
  @ApiQuery({ name: 'restaurant_id', required: false })
  apply(
    @CurrentUser() user: AuthUser | undefined,
    @Query('code') code: string,
    @Query('restaurant_id') restaurantId?: string,
  ) {
    return this.coupons.applyCoupon(
      code,
      restaurantId ? Number(restaurantId) : null,
      user?.id,
      false,
    );
  }

  @OptionalAuth()
  @Get('apply/taxi')
  @ApiOperation({ summary: 'Validate and return a taxi coupon by code' })
  @ApiQuery({ name: 'code' })
  @ApiQuery({ name: 'provider_id', required: false })
  applyTaxi(
    @CurrentUser() user: AuthUser | undefined,
    @Query('code') code: string,
    @Query('provider_id') providerId?: string,
  ) {
    return this.coupons.applyCoupon(
      code,
      providerId ? Number(providerId) : null,
      user?.id,
      true,
    );
  }
}
