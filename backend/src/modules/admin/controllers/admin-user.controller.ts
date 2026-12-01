import {
  Body,
  Controller,
  DefaultValuePipe,
  Get,
  Param,
  ParseIntPipe,
  Put,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { Actor, Permission } from '../../../common/auth/actor.decorator';
import { CurrentUser } from '../../../common/auth/auth.decorators';
import { AuthUser } from '../../../common/auth/actor.types';
import { ADMIN_PERMISSIONS as P } from '../../../common/auth/permissions';
import { AdminUserService } from '../services/admin-user.service';

/**
 * Admin management of customers, vendors and drivers: list/search, block/suspend, and
 * customer wallet/loyalty adjustments and per-store commission override.
 */
@ApiTags('admin-users')
@ApiBearerAuth()
@Actor('admin')
@Controller('admin')
export class AdminUserController {
  constructor(private readonly users: AdminUserService) {}

  // ---- customers ----

  @Permission(P.CUSTOMER_VIEW)
  @Get('customers')
  @ApiOperation({ summary: 'List/search customers' })
  @ApiQuery({ name: 'offset', required: false })
  @ApiQuery({ name: 'search', required: false })
  customers(
    @Query('offset', new DefaultValuePipe(1), ParseIntPipe) offset: number,
    @Query('search') search?: string,
  ) {
    return this.users.listCustomers(offset, 20, search);
  }

  @Permission(P.CUSTOMER_MANAGE)
  @Put('customers/:id/status')
  @ApiOperation({ summary: 'Block / unblock a customer' })
  customerStatus(
    @CurrentUser() u: AuthUser,
    @Param('id', ParseIntPipe) id: number,
    @Body('active') active: boolean,
  ) {
    return this.users.setCustomerStatus(u.id, id, active);
  }

  @Permission(P.CUSTOMER_MANAGE)
  @Put('customers/:id/wallet')
  @ApiOperation({ summary: 'Adjust a customer wallet (+/- amount)' })
  adjustWallet(
    @CurrentUser() u: AuthUser,
    @Param('id', ParseIntPipe) id: number,
    @Body() body: { amount: number; reason: string },
  ) {
    return this.users.adjustWallet(u.id, id, Number(body.amount), body.reason);
  }

  @Permission(P.CUSTOMER_MANAGE)
  @Put('customers/:id/loyalty')
  @ApiOperation({ summary: 'Adjust a customer’s loyalty points (+/-)' })
  adjustLoyalty(
    @CurrentUser() u: AuthUser,
    @Param('id', ParseIntPipe) id: number,
    @Body() body: { points: number; reason: string },
  ) {
    return this.users.adjustLoyalty(u.id, id, Number(body.points), body.reason);
  }

  // ---- vendors ----

  @Permission(P.VENDOR_VIEW)
  @Get('vendors')
  @ApiOperation({ summary: 'List/search vendors' })
  @ApiQuery({ name: 'offset', required: false })
  @ApiQuery({ name: 'status', required: false })
  @ApiQuery({ name: 'search', required: false })
  vendors(
    @Query('offset', new DefaultValuePipe(1), ParseIntPipe) offset: number,
    @Query('status') status?: string,
    @Query('search') search?: string,
  ) {
    return this.users.listVendors(offset, 20, status, search);
  }

  @Permission(P.VENDOR_MANAGE)
  @Put('vendors/:id/suspend')
  @ApiOperation({ summary: 'Suspend a vendor' })
  suspendVendor(@CurrentUser() u: AuthUser, @Param('id', ParseIntPipe) id: number) {
    return this.users.setVendorStatus(u.id, id, 'suspended');
  }

  @Permission(P.VENDOR_MANAGE)
  @Put('vendors/:id/reinstate')
  @ApiOperation({ summary: 'Reinstate a suspended vendor' })
  reinstateVendor(@CurrentUser() u: AuthUser, @Param('id', ParseIntPipe) id: number) {
    return this.users.setVendorStatus(u.id, id, 'approved');
  }

  @Permission(P.STORE_MANAGE)
  @Put('stores/:id/commission')
  @ApiOperation({ summary: 'Set / clear a store commission override' })
  storeCommission(
    @CurrentUser() u: AuthUser,
    @Param('id', ParseIntPipe) id: number,
    @Body('percent') percent: number | null,
  ) {
    return this.users.setStoreCommission(
      u.id,
      id,
      percent == null ? null : Number(percent),
    );
  }

  // ---- drivers ----

  @Permission(P.DELIVERY_MAN_VIEW)
  @Get('delivery-men')
  @ApiOperation({ summary: 'List/search drivers' })
  @ApiQuery({ name: 'offset', required: false })
  @ApiQuery({ name: 'status', required: false })
  @ApiQuery({ name: 'search', required: false })
  drivers(
    @Query('offset', new DefaultValuePipe(1), ParseIntPipe) offset: number,
    @Query('status') status?: string,
    @Query('search') search?: string,
  ) {
    return this.users.listDrivers(offset, 20, status, search);
  }

  @Permission(P.DELIVERY_MAN_MANAGE)
  @Put('delivery-men/:id/suspend')
  @ApiOperation({ summary: 'Suspend a driver' })
  suspendDriver(@CurrentUser() u: AuthUser, @Param('id', ParseIntPipe) id: number) {
    return this.users.setDriverStatus(u.id, id, 'suspended');
  }

  @Permission(P.DELIVERY_MAN_MANAGE)
  @Put('delivery-men/:id/reinstate')
  @ApiOperation({ summary: 'Reinstate a suspended driver' })
  reinstateDriver(@CurrentUser() u: AuthUser, @Param('id', ParseIntPipe) id: number) {
    return this.users.setDriverStatus(u.id, id, 'approved');
  }
}
