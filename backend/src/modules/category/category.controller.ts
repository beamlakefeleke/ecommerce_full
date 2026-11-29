import {
  Body,
  Controller,
  DefaultValuePipe,
  Get,
  Param,
  ParseIntPipe,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { CurrentUser, Public } from '../../common/auth/auth.decorators';
import { AuthUser } from '../../common/auth/jwt.strategy';
import { ZoneContext, ZoneCtx } from '../../common/context/zone-context';
import { CategoryService } from './category.service';
import { UpdateInterestDto } from './dto/update-interest.dto';

/**
 * Category routes mirror the Flutter category data source (under /api/v1):
 *   GET  /categories
 *   GET  /categories/childes/:parentId
 *   GET  /categories/items/:categoryId
 *   GET  /categories/stores/:categoryId
 *   POST /customer/update-interest  (authenticated)
 */
@ApiTags('category')
@Controller()
export class CategoryController {
  constructor(private readonly categories: CategoryService) {}

  @Public()
  @Get('categories')
  @ApiOperation({ summary: 'List top-level categories for the active module' })
  getCategories(@ZoneCtx() ctx: ZoneContext) {
    return this.categories.getCategories(ctx);
  }

  @Public()
  @Get('categories/childes/:parentId')
  @ApiOperation({ summary: 'List subcategories of a parent category' })
  getSubCategories(@Param('parentId', ParseIntPipe) parentId: number) {
    return this.categories.getSubCategories(parentId);
  }

  @Public()
  @Get('categories/items/:categoryId')
  @ApiOperation({ summary: 'Paginated items in a category' })
  @ApiQuery({ name: 'limit', required: false })
  @ApiQuery({ name: 'offset', required: false })
  @ApiQuery({ name: 'type', required: false })
  getCategoryItems(
    @Param('categoryId', ParseIntPipe) categoryId: number,
    @Query('offset', new DefaultValuePipe(1), ParseIntPipe) offset: number,
    @Query('limit', new DefaultValuePipe(10), ParseIntPipe) limit: number,
    @Query('type', new DefaultValuePipe('all')) type: string,
  ) {
    return this.categories.getCategoryItems(categoryId, offset, limit, type);
  }

  @Public()
  @Get('categories/stores/:categoryId')
  @ApiOperation({ summary: 'Paginated stores in a category' })
  @ApiQuery({ name: 'limit', required: false })
  @ApiQuery({ name: 'offset', required: false })
  @ApiQuery({ name: 'type', required: false })
  getCategoryStores(
    @Param('categoryId', ParseIntPipe) categoryId: number,
    @Query('offset', new DefaultValuePipe(1), ParseIntPipe) offset: number,
    @Query('limit', new DefaultValuePipe(10), ParseIntPipe) limit: number,
    @Query('type', new DefaultValuePipe('all')) type: string,
  ) {
    return this.categories.getCategoryStores(categoryId, offset, limit, type);
  }

  @ApiBearerAuth()
  @Post('customer/update-interest')
  @ApiOperation({ summary: "Save the customer's category interests" })
  updateInterest(
    @CurrentUser() user: AuthUser,
    @Body() dto: UpdateInterestDto,
  ) {
    return this.categories.updateInterest(user.id, dto.interest);
  }
}
