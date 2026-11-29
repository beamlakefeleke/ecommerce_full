import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { CurrentUser, OptionalAuth } from '../../common/auth/auth.decorators';
import { AuthUser } from '../../common/auth/jwt.strategy';
import { CartOwner, CartService } from './cart.service';
import { AddToCartDto } from './dto/add-to-cart.dto';
import { UpdateQuantityDto } from './dto/update-quantity.dto';

/**
 * Cart routes mirror the Flutter cart data source (under /api/v1). Every route works for
 * both a logged-in customer (bearer token) and a guest (?guest_id=). The owner is the
 * token's customer id when present, otherwise the guest_id query param.
 */
@ApiTags('cart')
@Controller('customer/cart')
export class CartController {
  constructor(private readonly cart: CartService) {}

  private owner(user: AuthUser | undefined, guestId?: string): CartOwner {
    return user ? { customerId: user.id } : { guestId };
  }

  @OptionalAuth()
  @Get('list')
  @ApiOperation({ summary: 'Get the cart list for the customer or guest' })
  @ApiQuery({ name: 'guest_id', required: false })
  list(
    @CurrentUser() user: AuthUser | undefined,
    @Query('guest_id') guestId?: string,
  ) {
    return this.cart.list(this.owner(user, guestId));
  }

  @OptionalAuth()
  @Post('add')
  @ApiOperation({ summary: 'Add an item to the cart; returns the full cart list' })
  @ApiQuery({ name: 'guest_id', required: false })
  add(
    @CurrentUser() user: AuthUser | undefined,
    @Body() dto: AddToCartDto,
    @Query('guest_id') guestId?: string,
  ) {
    return this.cart.add(this.owner(user, guestId), dto);
  }

  @OptionalAuth()
  @Put('update')
  @ApiOperation({ summary: 'Replace an existing cart line (by cart_id in body)' })
  @ApiQuery({ name: 'guest_id', required: false })
  update(
    @CurrentUser() user: AuthUser | undefined,
    @Body() dto: AddToCartDto,
    @Query('guest_id') guestId?: string,
  ) {
    return this.cart.update(this.owner(user, guestId), dto);
  }

  @OptionalAuth()
  @Put('update/:cartId')
  @ApiOperation({ summary: 'Patch a cart line price/quantity' })
  @ApiQuery({ name: 'guest_id', required: false })
  updateQuantity(
    @CurrentUser() user: AuthUser | undefined,
    @Param('cartId', ParseIntPipe) cartId: number,
    @Body() dto: UpdateQuantityDto,
    @Query('guest_id') guestId?: string,
  ) {
    return this.cart.updateQuantity(this.owner(user, guestId), cartId, dto);
  }

  @OptionalAuth()
  @Delete('remove-item/:cartId')
  @ApiOperation({ summary: 'Remove a single cart line' })
  @ApiQuery({ name: 'guest_id', required: false })
  removeItem(
    @CurrentUser() user: AuthUser | undefined,
    @Param('cartId', ParseIntPipe) cartId: number,
    @Query('guest_id') guestId?: string,
  ) {
    return this.cart.removeItem(this.owner(user, guestId), cartId);
  }

  @OptionalAuth()
  @Delete('remove')
  @ApiOperation({ summary: 'Clear the whole cart' })
  @ApiQuery({ name: 'guest_id', required: false })
  clear(
    @CurrentUser() user: AuthUser | undefined,
    @Query('guest_id') guestId?: string,
  ) {
    return this.cart.clear(this.owner(user, guestId));
  }
}
