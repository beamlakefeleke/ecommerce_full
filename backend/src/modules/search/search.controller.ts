import {
  Controller,
  DefaultValuePipe,
  Get,
  ParseIntPipe,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { OptionalAuth, Public } from '../../common/auth/auth.decorators';
import { ZoneContext, ZoneCtx } from '../../common/context/zone-context';
import { SearchService } from './search.service';

/**
 * Search routes mirror the Flutter search data source (under /api/v1):
 *   GET /items/search
 *   GET /stores/search
 *   GET /customer/suggested-items
 * These also serve the category/store "search" calls that hit the same paths.
 */
@ApiTags('search')
@Controller()
export class SearchController {
  constructor(private readonly search: SearchService) {}

  @Public()
  @Get('items/search')
  @ApiOperation({ summary: 'Search items (optional store/category/type filters)' })
  @ApiQuery({ name: 'name', required: false })
  @ApiQuery({ name: 'store_id', required: false })
  @ApiQuery({ name: 'category_id', required: false })
  @ApiQuery({ name: 'type', required: false })
  @ApiQuery({ name: 'offset', required: false })
  @ApiQuery({ name: 'limit', required: false })
  searchItems(
    @ZoneCtx() ctx: ZoneContext,
    @Query('name', new DefaultValuePipe('')) name: string,
    @Query('type', new DefaultValuePipe('all')) type: string,
    @Query('offset', new DefaultValuePipe(1), ParseIntPipe) offset: number,
    @Query('limit', new DefaultValuePipe(50), ParseIntPipe) limit: number,
    @Query('store_id') storeId?: string,
    @Query('category_id') categoryId?: string,
  ) {
    return this.search.searchItems(
      ctx,
      name,
      offset,
      limit,
      storeId ? Number(storeId) : null,
      categoryId ? Number(categoryId) : null,
      type,
    );
  }

  @Public()
  @Get('stores/search')
  @ApiOperation({ summary: 'Search stores (optional category/type filters)' })
  @ApiQuery({ name: 'name', required: false })
  @ApiQuery({ name: 'category_id', required: false })
  @ApiQuery({ name: 'offset', required: false })
  @ApiQuery({ name: 'limit', required: false })
  searchStores(
    @ZoneCtx() ctx: ZoneContext,
    @Query('name', new DefaultValuePipe('')) name: string,
    @Query('offset', new DefaultValuePipe(1), ParseIntPipe) offset: number,
    @Query('limit', new DefaultValuePipe(50), ParseIntPipe) limit: number,
    @Query('category_id') categoryId?: string,
  ) {
    return this.search.searchStores(
      ctx,
      name,
      offset,
      limit,
      categoryId ? Number(categoryId) : null,
    );
  }

  @OptionalAuth()
  @ApiBearerAuth()
  @Get('customer/suggested-items')
  @ApiOperation({ summary: 'Suggested items for the customer' })
  suggested(@ZoneCtx() ctx: ZoneContext) {
    return this.search.getSuggestedItems(ctx);
  }
}
