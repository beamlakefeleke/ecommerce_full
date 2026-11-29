import {
  BadRequestException,
  Controller,
  Delete,
  Get,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/auth/auth.decorators';
import { AuthUser } from '../../common/auth/jwt.strategy';
import { FavouriteService } from './favourite.service';

/**
 * Wishlist routes mirror the Flutter favourite data source (under /api/v1, bearer auth):
 *   GET    /customer/wish-list
 *   POST   /customer/wish-list/add?item_id=|store_id=
 *   DELETE /customer/wish-list/remove?item_id=|store_id=
 */
@ApiTags('favourite')
@ApiBearerAuth()
@Controller('customer/wish-list')
export class FavouriteController {
  constructor(private readonly favourites: FavouriteService) {}

  @Get()
  @ApiOperation({ summary: 'Get the customer wishlist grouped by item/store' })
  getList(@CurrentUser() user: AuthUser) {
    return this.favourites.getList(user.id);
  }

  @Post('add')
  @ApiOperation({ summary: 'Add an item or store to the wishlist' })
  @ApiQuery({ name: 'item_id', required: false })
  @ApiQuery({ name: 'store_id', required: false })
  add(
    @CurrentUser() user: AuthUser,
    @Query('item_id') itemId?: string,
    @Query('store_id') storeId?: string,
  ) {
    const { id, isStore } = this.resolveTarget(itemId, storeId);
    return this.favourites.add(user.id, id, isStore);
  }

  @Delete('remove')
  @ApiOperation({ summary: 'Remove an item or store from the wishlist' })
  @ApiQuery({ name: 'item_id', required: false })
  @ApiQuery({ name: 'store_id', required: false })
  remove(
    @CurrentUser() user: AuthUser,
    @Query('item_id') itemId?: string,
    @Query('store_id') storeId?: string,
  ) {
    const { id, isStore } = this.resolveTarget(itemId, storeId);
    return this.favourites.remove(user.id, id, isStore);
  }

  private resolveTarget(
    itemId?: string,
    storeId?: string,
  ): { id: number; isStore: boolean } {
    if (storeId != null && storeId !== '') {
      return { id: Number(storeId), isStore: true };
    }
    if (itemId != null && itemId !== '') {
      return { id: Number(itemId), isStore: false };
    }
    throw new BadRequestException({
      message: 'item_id or store_id is required',
      errors: [{ code: 'wishlist', message: 'item_id or store_id required' }],
    });
  }
}
