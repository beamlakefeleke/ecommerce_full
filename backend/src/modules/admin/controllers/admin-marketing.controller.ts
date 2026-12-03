import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Post,
  Put,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Actor, Permission } from '../../../common/auth/actor.decorator';
import { CurrentUser } from '../../../common/auth/auth.decorators';
import { AuthUser } from '../../../common/auth/actor.types';
import { ADMIN_PERMISSIONS as P } from '../../../common/auth/permissions';
import { AdminMarketingService } from '../services/admin-marketing.service';

/** Admin marketing: banners, coupons, campaigns, flash sales, wallet bonuses, ad slots, push. */
@ApiTags('admin-marketing')
@ApiBearerAuth()
@Actor('admin')
@Controller('admin')
export class AdminMarketingController {
  constructor(private readonly svc: AdminMarketingService) {}

  // banners
  @Permission(P.MARKETING_MANAGE) @Get('banners')
  @ApiOperation({ summary: 'List house banners' })
  banners() { return this.svc.listBanners(); }

  @Permission(P.MARKETING_MANAGE) @Post('banners')
  @ApiOperation({ summary: 'Create/update a banner' })
  upsertBanner(@CurrentUser() u: AuthUser, @Body() body: Record<string, unknown>) {
    return this.svc.upsertBanner(u.id, body as never);
  }

  @Permission(P.MARKETING_MANAGE) @Delete('banners/:id')
  @ApiOperation({ summary: 'Delete a banner' })
  deleteBanner(@CurrentUser() u: AuthUser, @Param('id', ParseIntPipe) id: number) {
    return this.svc.deleteBanner(u.id, id);
  }

  // coupons
  @Permission(P.MARKETING_MANAGE) @Get('coupons')
  @ApiOperation({ summary: 'List admin coupons' })
  coupons() { return this.svc.listCoupons(); }

  @Permission(P.MARKETING_MANAGE) @Post('coupons')
  @ApiOperation({ summary: 'Create/update a coupon' })
  upsertCoupon(
    @CurrentUser() u: AuthUser,
    @Body() body: { code: string; discount: number; discount_type: string },
  ) {
    return this.svc.upsertCoupon(u.id, body as never);
  }

  @Permission(P.MARKETING_MANAGE) @Delete('coupons/:id')
  @ApiOperation({ summary: 'Delete a coupon' })
  deleteCoupon(@CurrentUser() u: AuthUser, @Param('id', ParseIntPipe) id: number) {
    return this.svc.deleteCoupon(u.id, id);
  }

  // campaigns
  @Permission(P.MARKETING_MANAGE) @Get('campaigns')
  @ApiOperation({ summary: 'List campaigns' })
  campaigns() { return this.svc.listCampaigns(); }

  @Permission(P.MARKETING_MANAGE) @Post('campaigns')
  @ApiOperation({ summary: 'Create a campaign' })
  createCampaign(
    @CurrentUser() u: AuthUser,
    @Body()
    body: { title: string; available_date_starts: string; available_date_ends: string },
  ) {
    return this.svc.createCampaign(u.id, body as never);
  }

  @Permission(P.MARKETING_MANAGE) @Put('campaigns/:id/stores/:storeId')
  @ApiOperation({ summary: 'Approve/reject a store’s campaign join' })
  decideCampaignStore(
    @CurrentUser() u: AuthUser,
    @Param('id', ParseIntPipe) id: number,
    @Param('storeId', ParseIntPipe) storeId: number,
    @Body('approve') approve: boolean,
  ) {
    return this.svc.decideCampaignStore(u.id, id, storeId, approve);
  }

  // flash sales
  @Permission(P.MARKETING_MANAGE) @Get('flash-sales')
  @ApiOperation({ summary: 'List flash sales' })
  flashSales() { return this.svc.listFlashSales(); }

  @Permission(P.MARKETING_MANAGE) @Post('flash-sales')
  @ApiOperation({ summary: 'Create a flash sale' })
  createFlashSale(
    @CurrentUser() u: AuthUser,
    @Body()
    body: { item_id: number; discount: number; start_date: string; end_date: string },
  ) {
    return this.svc.createFlashSale(u.id, body as never);
  }

  @Permission(P.MARKETING_MANAGE) @Delete('flash-sales/:id')
  @ApiOperation({ summary: 'Delete a flash sale' })
  deleteFlashSale(@CurrentUser() u: AuthUser, @Param('id', ParseIntPipe) id: number) {
    return this.svc.deleteFlashSale(u.id, id);
  }

  // wallet bonuses
  @Permission(P.MARKETING_MANAGE) @Get('wallet-bonuses')
  @ApiOperation({ summary: 'List wallet add-fund bonuses' })
  walletBonuses() { return this.svc.listWalletBonuses(); }

  @Permission(P.MARKETING_MANAGE) @Post('wallet-bonuses')
  @ApiOperation({ summary: 'Create/update a wallet bonus' })
  upsertWalletBonus(
    @CurrentUser() u: AuthUser,
    @Body() body: { bonus_type: string; bonus_amount: number },
  ) {
    return this.svc.upsertWalletBonus(u.id, body as never);
  }

  // ad placements
  @Permission(P.AD_PLACEMENT_MANAGE) @Get('ad-placements')
  @ApiOperation({ summary: 'List ad placements and prices' })
  adPlacements() { return this.svc.listAdPlacements(); }

  @Permission(P.AD_PLACEMENT_MANAGE) @Post('ad-placements')
  @ApiOperation({ summary: 'Create/update an ad placement + price' })
  upsertPlacement(
    @CurrentUser() u: AuthUser,
    @Body() body: { code: string; name: string; price_per_day: number },
  ) {
    return this.svc.upsertAdPlacement(u.id, body as never);
  }

  // push broadcast
  @Permission(P.MARKETING_MANAGE) @Post('notifications/send')
  @ApiOperation({ summary: 'Send a push notification to customers' })
  sendPush(
    @CurrentUser() u: AuthUser,
    @Body() body: { title: string; description: string; image?: string; zone_id?: number },
  ) {
    return this.svc.sendPushBroadcast(u.id, body);
  }
}
