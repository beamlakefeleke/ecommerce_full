import {
  Body,
  Controller,
  DefaultValuePipe,
  Get,
  Param,
  ParseIntPipe,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { Actor, Permission } from '../../../common/auth/actor.decorator';
import { CurrentUser } from '../../../common/auth/auth.decorators';
import { AuthUser } from '../../../common/auth/actor.types';
import { ADMIN_PERMISSIONS as P } from '../../../common/auth/permissions';
import { AdminOrderService } from '../services/admin-order.service';

/**
 * Admin order oversight: list/filter, live board, details+timeline, status override,
 * manual driver assignment and refunds.
 */
@ApiTags('admin-order')
@ApiBearerAuth()
@Actor('admin')
@Controller('admin/orders')
export class AdminOrderController {
  constructor(private readonly orders: AdminOrderService) {}

  @Permission(P.ORDER_VIEW)
  @Get()
  @ApiOperation({ summary: 'List/filter all orders' })
  @ApiQuery({ name: 'status', required: false })
  @ApiQuery({ name: 'delivery_status', required: false })
  @ApiQuery({ name: 'store_id', required: false })
  @ApiQuery({ name: 'zone_id', required: false })
  @ApiQuery({ name: 'module_id', required: false })
  @ApiQuery({ name: 'search', required: false })
  @ApiQuery({ name: 'offset', required: false })
  list(
    @Query('offset', new DefaultValuePipe(1), ParseIntPipe) offset: number,
    @Query('status') status?: string,
    @Query('delivery_status') deliveryStatus?: string,
    @Query('store_id') storeId?: string,
    @Query('zone_id') zoneId?: string,
    @Query('module_id') moduleId?: string,
    @Query('search') search?: string,
  ) {
    return this.orders.list(
      {
        status,
        deliveryStatus,
        storeId: storeId ? Number(storeId) : undefined,
        zoneId: zoneId ? Number(zoneId) : undefined,
        moduleId: moduleId ? Number(moduleId) : undefined,
        search,
      },
      offset,
    );
  }

  @Permission(P.ORDER_VIEW)
  @Get('live')
  @ApiOperation({ summary: 'Active orders for the live board / map' })
  @ApiQuery({ name: 'zone_id', required: false })
  live(@Query('zone_id') zoneId?: string) {
    return this.orders.live(zoneId ? Number(zoneId) : null);
  }

  @Permission(P.ORDER_VIEW)
  @Get(':id')
  @ApiOperation({ summary: 'Order details, transaction and timeline' })
  details(@Param('id', ParseIntPipe) id: number) {
    return this.orders.details(id);
  }

  @Permission(P.ORDER_MANAGE)
  @Put(':id/status')
  @ApiOperation({ summary: 'Override an order’s status' })
  override(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseIntPipe) id: number,
    @Body() body: { status: string; note?: string },
  ) {
    return this.orders.overrideStatus(user.id, id, body.status, body.note);
  }

  @Permission(P.ORDER_ASSIGN_DRIVER)
  @Put(':id/assign-driver')
  @ApiOperation({ summary: 'Manually assign a driver' })
  assign(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseIntPipe) id: number,
    @Body('delivery_man_id') deliveryManId: number,
  ) {
    return this.orders.assignDriver(user.id, id, Number(deliveryManId));
  }

  @Permission(P.ORDER_REFUND)
  @Post(':id/refund')
  @ApiOperation({ summary: 'Approve or reject a refund' })
  refund(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseIntPipe) id: number,
    @Body() body: { approve: boolean; note?: string },
  ) {
    return this.orders.refund(user.id, id, body.approve, body.note);
  }
}
