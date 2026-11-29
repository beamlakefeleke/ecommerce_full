import {
  Controller,
  DefaultValuePipe,
  Get,
  Param,
  ParseIntPipe,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { Public } from '../../common/auth/auth.decorators';
import { ZoneContext, ZoneCtx } from '../../common/context/zone-context';
import { StoreService } from './store.service';

/**
 * Store routes mirror the Flutter store data source (under /api/v1, public, zone-scoped):
 *   GET /stores/get-stores/:filter
 *   GET /stores/popular | /stores/latest | /stores/recommended
 *   GET /stores/details/:idOrSlug
 *   GET /items/latest?store_id=&category_id=&offset=   (store item list)
 *   GET /customer/visit-again
 *   GET /banners/:storeId   (store-page banners)
 */
@ApiTags('store')
@Controller()
export class StoreController {
  constructor(private readonly stores: StoreService) {}

  @Public()
  @Get('stores/get-stores/:filter')
  @ApiOperation({ summary: 'Paginated store list by filter (all/featured/popular)' })
  @ApiQuery({ name: 'offset', required: false })
  @ApiQuery({ name: 'limit', required: false })
  @ApiQuery({ name: 'featured', required: false })
  getStoreList(
    @ZoneCtx() ctx: ZoneContext,
    @Param('filter') filter: string,
    @Query('offset', new DefaultValuePipe(1), ParseIntPipe) offset: number,
    @Query('limit', new DefaultValuePipe(12), ParseIntPipe) limit: number,
    @Query('featured') featured?: string,
  ) {
    const filterBy = featured === '1' ? 'featured' : filter;
    return this.stores.getStoreList(ctx, filterBy, offset, limit);
  }

  @Public()
  @Get('stores/popular')
  @ApiOperation({ summary: 'Popular stores' })
  popular(@ZoneCtx() ctx: ZoneContext) {
    return this.stores.getPopular(ctx);
  }

  @Public()
  @Get('stores/latest')
  @ApiOperation({ summary: 'Latest stores' })
  latest(@ZoneCtx() ctx: ZoneContext) {
    return this.stores.getLatest(ctx);
  }

  @Public()
  @Get('stores/recommended')
  @ApiOperation({ summary: 'Recommended stores' })
  recommended(@ZoneCtx() ctx: ZoneContext) {
    return this.stores.getRecommended(ctx);
  }

  @Public()
  @Get('stores/details/:idOrSlug')
  @ApiOperation({ summary: 'Store details by id or slug' })
  details(@Param('idOrSlug') idOrSlug: string) {
    return this.stores.getStoreDetails(idOrSlug);
  }

  // Store item list — the client calls /items/latest with store_id.
  @Public()
  @Get('items/latest')
  @ApiOperation({ summary: 'Store item list (paginated)' })
  @ApiQuery({ name: 'store_id', required: false })
  @ApiQuery({ name: 'category_id', required: false })
  @ApiQuery({ name: 'offset', required: false })
  @ApiQuery({ name: 'type', required: false })
  storeItems(
    @Query('store_id', new DefaultValuePipe(0), ParseIntPipe) storeId: number,
    @Query('offset', new DefaultValuePipe(1), ParseIntPipe) offset: number,
    @Query('type', new DefaultValuePipe('all')) type: string,
    @Query('category_id') categoryId?: string,
  ) {
    return this.stores.getStoreItems(
      storeId,
      categoryId ? Number(categoryId) : null,
      offset,
      type,
    );
  }

  @ApiBearerAuth()
  @Get('customer/visit-again')
  @ApiOperation({ summary: 'Visit-again stores for the customer' })
  visitAgain(@ZoneCtx() ctx: ZoneContext) {
    return this.stores.getVisitAgain(ctx);
  }

  @Public()
  @Get('banners/:storeId')
  @ApiOperation({ summary: 'Store-page banners' })
  storeBanners(@Param('storeId', ParseIntPipe) storeId: number) {
    return this.stores.getStoreBanners(storeId);
  }
}
