import { Controller, DefaultValuePipe, Get, Query } from '@nestjs/common';
import { ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { Public } from '../../common/auth/auth.decorators';
import { ZoneContext, ZoneCtx } from '../../common/context/zone-context';
import { BannerService } from './banner.service';

/**
 * Routes mirror the Flutter banner data source (under /api/v1). These are public reads
 * filtered by the request's moduleId/zoneId headers (guests see banners too).
 *   GET /banners            -> { campaigns, banners }
 *   GET /banners?featured=1 -> featured subset
 *   GET /banners/taxi       -> taxi subset
 *   GET /other-banners      -> promotional + parcel banner superset
 */
@ApiTags('banner')
@Controller()
export class BannerController {
  constructor(private readonly banners: BannerService) {}

  @Public()
  @Get('banners')
  @ApiOperation({ summary: 'List home banners (featured=1 for the featured subset)' })
  @ApiQuery({ name: 'featured', required: false, example: '1' })
  getBanners(
    @ZoneCtx() ctx: ZoneContext,
    @Query('featured', new DefaultValuePipe('')) featured: string,
  ) {
    return this.banners.getBanners(ctx, featured === '1' || featured === 'true');
  }

  @Public()
  @Get('banners/taxi')
  @ApiOperation({ summary: 'List taxi banners' })
  getTaxiBanners(@ZoneCtx() ctx: ZoneContext) {
    return this.banners.getTaxiBanners(ctx);
  }

  @Public()
  @Get('other-banners')
  @ApiOperation({ summary: 'Promotional + parcel "other" banners' })
  getOtherBanners(@ZoneCtx() ctx: ZoneContext) {
    return this.banners.getOtherBanners(ctx);
  }
}
