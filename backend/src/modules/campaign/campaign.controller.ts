import { Controller, Get, ParseIntPipe, Query } from '@nestjs/common';
import { ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { Public } from '../../common/auth/auth.decorators';
import { ZoneContext, ZoneCtx } from '../../common/context/zone-context';
import { CampaignService } from './campaign.service';

/**
 * Campaign routes mirror the Flutter campaign data source (under /api/v1, public):
 *   GET /campaigns/basic
 *   GET /campaigns/basic-campaign-details?basic_campaign_id=
 *   GET /campaigns/item
 */
@ApiTags('campaign')
@Controller('campaigns')
export class CampaignController {
  constructor(private readonly campaigns: CampaignService) {}

  @Public()
  @Get('basic')
  @ApiOperation({ summary: 'Basic (store) campaigns' })
  basic(@ZoneCtx() ctx: ZoneContext) {
    return this.campaigns.getBasicCampaigns(ctx);
  }

  @Public()
  @Get('basic-campaign-details')
  @ApiOperation({ summary: 'A single basic campaign with its stores' })
  @ApiQuery({ name: 'basic_campaign_id' })
  basicDetails(@Query('basic_campaign_id', ParseIntPipe) id: number) {
    return this.campaigns.getBasicCampaignDetails(id);
  }

  @Public()
  @Get('item')
  @ApiOperation({ summary: 'Item campaigns (time-boxed special prices)' })
  item(@ZoneCtx() ctx: ZoneContext) {
    return this.campaigns.getItemCampaigns(ctx);
  }
}
