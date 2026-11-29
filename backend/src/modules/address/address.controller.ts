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
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/auth/auth.decorators';
import { AuthUser } from '../../common/auth/jwt.strategy';
import { AddressService } from './address.service';
import { UpsertAddressDto } from './dto/address.dto';

/**
 * Routes mirror the Flutter address data source exactly (under global prefix /api/v1):
 *   GET    /customer/address/list
 *   POST   /customer/address/add
 *   PUT    /customer/address/update/:id        (client sends PUT directly)
 *   DELETE /customer/address/delete?address_id= (client sends POST + _method:delete)
 */
@ApiTags('address')
@ApiBearerAuth()
@Controller('customer/address')
export class AddressController {
  constructor(private readonly addresses: AddressService) {}

  @Get('list')
  @ApiOperation({ summary: 'List the current customer addresses' })
  list(@CurrentUser() user: AuthUser) {
    return this.addresses.list(user.id);
  }

  @Post('add')
  @ApiOperation({ summary: 'Add an address; returns the resolved zone_ids' })
  add(@CurrentUser() user: AuthUser, @Body() dto: UpsertAddressDto) {
    return this.addresses.add(user.id, dto);
  }

  @Put('update/:id')
  @ApiOperation({ summary: 'Update an address by id' })
  update(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpsertAddressDto,
  ) {
    return this.addresses.update(user.id, id, dto);
  }

  // Client: POST /customer/address/delete?address_id=<id> with { _method: delete }.
  // MethodOverrideMiddleware rewrites the verb to DELETE, so this handler matches.
  @Delete('delete')
  @ApiOperation({ summary: 'Delete an address by id (query: address_id)' })
  remove(
    @CurrentUser() user: AuthUser,
    @Query('address_id', ParseIntPipe) addressId: number,
  ) {
    return this.addresses.remove(user.id, addressId);
  }
}
