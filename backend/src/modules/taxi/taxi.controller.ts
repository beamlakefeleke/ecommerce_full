import {
  Body,
  Controller,
  DefaultValuePipe,
  Get,
  ParseFloatPipe,
  ParseIntPipe,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { CurrentUser, Public } from '../../common/auth/auth.decorators';
import { AuthUser } from '../../common/auth/jwt.strategy';
import { ZoneContext, ZoneCtx } from '../../common/context/zone-context';
import { TaxiService } from './taxi.service';
import { PlaceTripDto } from './dto/place-trip.dto';

/**
 * Taxi-booking routes mirror the Flutter taxi data source (under /api/v1):
 *   GET  /vehicles/top-rated/list
 *   GET  /vehicles/list
 *   GET  /vehicles/brand/list
 *   POST /trip/place            (bearer)
 *   GET  /trip/list             (bearer)
 *   GET  /config/direction-api
 * Taxi coupons/banners are served by coupon/banner (isTaxi); place-details by location.
 */
@ApiTags('taxi')
@Controller()
export class TaxiController {
  constructor(private readonly taxi: TaxiService) {}

  @Public()
  @Get('vehicles/top-rated/list')
  @ApiOperation({ summary: 'Top-rated vehicles' })
  @ApiQuery({ name: 'offset', required: false })
  topRated(
    @ZoneCtx() ctx: ZoneContext,
    @Query('offset', new DefaultValuePipe(1), ParseIntPipe) offset: number,
  ) {
    return this.taxi.getTopRated(ctx, offset);
  }

  @Public()
  @Get('vehicles/list')
  @ApiOperation({ summary: 'Vehicles for a trip (filterable)' })
  @ApiQuery({ name: 'offset', required: false })
  @ApiQuery({ name: 'filter_min_price', required: false })
  @ApiQuery({ name: 'filter_max_price', required: false })
  @ApiQuery({ name: 'filter_brand', required: false })
  @ApiQuery({ name: 'search', required: false })
  vehicles(
    @ZoneCtx() ctx: ZoneContext,
    @Query('offset', new DefaultValuePipe(1), ParseIntPipe) offset: number,
    @Query('filter_min_price') minPrice?: string,
    @Query('filter_max_price') maxPrice?: string,
    @Query('filter_brand') brand?: string,
    @Query('search') search?: string,
  ) {
    return this.taxi.getVehicles(ctx, offset, {
      minPrice: minPrice ? Number(minPrice) : undefined,
      maxPrice: maxPrice ? Number(maxPrice) : undefined,
      brandId: brand ? Number(brand) : undefined,
      search: search || undefined,
    });
  }

  @Public()
  @Get('vehicles/brand/list')
  @ApiOperation({ summary: 'Vehicle brands' })
  brands(@ZoneCtx() ctx: ZoneContext) {
    return this.taxi.getBrands(ctx);
  }

  @ApiBearerAuth()
  @Post('trip/place')
  @ApiOperation({ summary: 'Place a taxi trip' })
  placeTrip(@CurrentUser() user: AuthUser, @Body() dto: PlaceTripDto) {
    return this.taxi.placeTrip(user.id, dto);
  }

  @ApiBearerAuth()
  @Get('trip/list')
  @ApiOperation({ summary: 'Running trips for the customer' })
  @ApiQuery({ name: 'offset', required: false })
  trips(
    @CurrentUser() user: AuthUser,
    @Query('offset', new DefaultValuePipe(1), ParseIntPipe) offset: number,
  ) {
    return this.taxi.getRunningTrips(user.id, offset);
  }

  @Public()
  @Get('config/direction-api')
  @ApiOperation({ summary: 'Directions between two points (polyline envelope)' })
  @ApiQuery({ name: 'origin_lat' })
  @ApiQuery({ name: 'origin_lng' })
  @ApiQuery({ name: 'destination_lat' })
  @ApiQuery({ name: 'destination_lng' })
  direction(
    @Query('origin_lat', ParseFloatPipe) originLat: number,
    @Query('origin_lng', ParseFloatPipe) originLng: number,
    @Query('destination_lat', ParseFloatPipe) destLat: number,
    @Query('destination_lng', ParseFloatPipe) destLng: number,
  ) {
    return this.taxi.directionApi(originLat, originLng, destLat, destLng);
  }
}
