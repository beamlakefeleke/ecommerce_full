import {
  Controller,
  DefaultValuePipe,
  Get,
  Param,
  ParseIntPipe,
  Query,
} from '@nestjs/common';
import { ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { Public } from '../../common/auth/auth.decorators';
import { ZoneContext, ZoneCtx } from '../../common/context/zone-context';
import { ItemService } from './item.service';

/**
 * Item routes mirror the Flutter item data source (under /api/v1, public, zone-scoped):
 *   GET /items/popular?type=
 *   GET /items/most-reviewed?type=
 *   GET /items/recommended?filter=
 *   GET /items/discounted?type=
 *   GET /items/details/:id
 *   GET /items/basic
 *   GET /categories/featured/items
 *   GET /common-condition
 *   GET /common-condition/items/:id
 */
@ApiTags('item')
@Controller()
export class ItemController {
  constructor(private readonly items: ItemService) {}

  @Public()
  @Get('items/popular')
  @ApiOperation({ summary: 'Popular items' })
  @ApiQuery({ name: 'type', required: false })
  popular(
    @ZoneCtx() ctx: ZoneContext,
    @Query('type', new DefaultValuePipe('all')) type: string,
  ) {
    return this.items.getPopular(ctx, type);
  }

  @Public()
  @Get('items/most-reviewed')
  @ApiOperation({ summary: 'Most-reviewed items (paginated envelope)' })
  @ApiQuery({ name: 'type', required: false })
  reviewed(
    @ZoneCtx() ctx: ZoneContext,
    @Query('type', new DefaultValuePipe('all')) type: string,
  ) {
    return this.items.getReviewed(ctx, type);
  }

  @Public()
  @Get('items/recommended')
  @ApiOperation({ summary: 'Recommended items (store_id scopes to a store)' })
  @ApiQuery({ name: 'filter', required: false })
  @ApiQuery({ name: 'store_id', required: false })
  recommended(
    @ZoneCtx() ctx: ZoneContext,
    @Query('store_id') storeId?: string,
  ) {
    if (storeId) {
      return this.items.getStoreRecommended(Number(storeId));
    }
    return this.items.getRecommended(ctx);
  }

  @Public()
  @Get('items/discounted')
  @ApiOperation({ summary: 'Discounted items' })
  @ApiQuery({ name: 'type', required: false })
  discounted(
    @ZoneCtx() ctx: ZoneContext,
    @Query('type', new DefaultValuePipe('all')) type: string,
  ) {
    return this.items.getDiscounted(ctx, type);
  }

  @Public()
  @Get('items/basic')
  @ApiOperation({ summary: 'Basic medicine items (pharmacy)' })
  basicMedicine(@ZoneCtx() ctx: ZoneContext) {
    return this.items.getBasicMedicine(ctx);
  }

  @Public()
  @Get('items/set-menu')
  @ApiOperation({ summary: 'Set-menu items (food)' })
  setMenu(@ZoneCtx() ctx: ZoneContext) {
    return this.items.getSetMenu(ctx);
  }

  @Public()
  @Get('items/suggested')
  @ApiOperation({ summary: 'Suggested items for the cart store (paginated envelope)' })
  @ApiQuery({ name: 'store_id', required: false })
  @ApiQuery({ name: 'recommended', required: false })
  @ApiQuery({ name: 'offset', required: false })
  @ApiQuery({ name: 'limit', required: false })
  suggested(
    @Query('store_id') storeId?: string,
    @Query('offset', new DefaultValuePipe(1), ParseIntPipe) offset = 1,
    @Query('limit', new DefaultValuePipe(50), ParseIntPipe) limit = 50,
  ) {
    return this.items.getSuggested(storeId ? Number(storeId) : null, offset, limit);
  }

  @Public()
  @Get('items/details/:id')
  @ApiOperation({ summary: 'Item details' })
  details(@Param('id', ParseIntPipe) id: number) {
    return this.items.getDetails(id);
  }

  @Public()
  @Get('categories/featured/items')
  @ApiOperation({ summary: 'Featured-category items' })
  featuredCategoryItems(@ZoneCtx() ctx: ZoneContext) {
    return this.items.getReviewed(ctx, 'all');
  }

  @Public()
  @Get('common-condition')
  @ApiOperation({ summary: 'Pharmacy common conditions' })
  commonConditions(@ZoneCtx() ctx: ZoneContext) {
    return this.items.getCommonConditions(ctx);
  }

  @Public()
  @Get('common-condition/items/:id')
  @ApiOperation({ summary: 'Items for a common condition' })
  conditionWiseItems(
    @ZoneCtx() ctx: ZoneContext,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.items.getConditionWiseItems(ctx, id);
  }
}
