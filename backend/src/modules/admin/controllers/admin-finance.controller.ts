import {
  Body,
  Controller,
  DefaultValuePipe,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { CommissionScope } from '@prisma/client';
import { Actor, Permission } from '../../../common/auth/actor.decorator';
import { CurrentUser } from '../../../common/auth/auth.decorators';
import { AuthUser } from '../../../common/auth/actor.types';
import { ADMIN_PERMISSIONS as P } from '../../../common/auth/permissions';
import { AdminFinanceService } from '../services/admin-finance.service';

/**
 * Admin finance: commission rules, withdrawals, driver cash collection, order
 * transactions.
 */
@ApiTags('admin-finance')
@ApiBearerAuth()
@Actor('admin')
@Controller('admin')
export class AdminFinanceController {
  constructor(private readonly finance: AdminFinanceService) {}

  // ---- commission ----

  @Permission(P.COMMISSION_MANAGE)
  @Get('commission-rules')
  @ApiOperation({ summary: 'List commission rules' })
  rules() {
    return this.finance.listCommissionRules();
  }

  @Permission(P.COMMISSION_MANAGE)
  @Post('commission-rules')
  @ApiOperation({ summary: 'Create or update a commission rule' })
  upsertRule(
    @CurrentUser() u: AuthUser,
    @Body()
    body: {
      scope: CommissionScope;
      module_id?: number;
      category_id?: number;
      store_id?: number;
      order_commission_percent: number;
      delivery_commission_percent?: number;
      taxi_commission_percent?: number;
    },
  ) {
    return this.finance.upsertCommissionRule(u.id, body);
  }

  @Permission(P.COMMISSION_MANAGE)
  @Delete('commission-rules/:id')
  @ApiOperation({ summary: 'Delete a commission rule (not the global one)' })
  deleteRule(@CurrentUser() u: AuthUser, @Param('id', ParseIntPipe) id: number) {
    return this.finance.deleteCommissionRule(u.id, id);
  }

  // ---- withdrawals ----

  @Permission(P.FINANCE_VIEW)
  @Get('withdrawals')
  @ApiOperation({ summary: 'List withdrawal requests' })
  @ApiQuery({ name: 'status', required: false })
  @ApiQuery({ name: 'offset', required: false })
  withdrawals(
    @Query('offset', new DefaultValuePipe(1), ParseIntPipe) offset: number,
    @Query('status') status?: string,
  ) {
    return this.finance.listWithdrawals(status, offset);
  }

  @Permission(P.WITHDRAW_MANAGE)
  @Put('withdrawals/:id/decide')
  @ApiOperation({ summary: 'Approve / reject / mark paid a withdrawal' })
  decide(
    @CurrentUser() u: AuthUser,
    @Param('id', ParseIntPipe) id: number,
    @Body()
    body: {
      decision: 'approve' | 'reject' | 'paid';
      admin_note?: string;
      transaction_ref?: string;
    },
  ) {
    return this.finance.decideWithdrawal(u.id, id, body.decision, {
      adminNote: body.admin_note,
      transactionRef: body.transaction_ref,
    });
  }

  // ---- cash collection ----

  @Permission(P.CASH_COLLECT)
  @Post('delivery-men/:id/collect-cash')
  @ApiOperation({ summary: 'Collect cash in hand from a driver' })
  collectCash(
    @CurrentUser() u: AuthUser,
    @Param('id', ParseIntPipe) id: number,
    @Body() body: { amount: number; method?: string; reference?: string },
  ) {
    return this.finance.collectCash(
      u.id,
      id,
      Number(body.amount),
      body.method ?? 'cash',
      body.reference ?? null,
    );
  }

  // ---- transactions ----

  @Permission(P.FINANCE_VIEW)
  @Get('order-transactions')
  @ApiOperation({ summary: 'Order money-split transactions' })
  @ApiQuery({ name: 'store_id', required: false })
  @ApiQuery({ name: 'delivery_man_id', required: false })
  @ApiQuery({ name: 'offset', required: false })
  transactions(
    @Query('offset', new DefaultValuePipe(1), ParseIntPipe) offset: number,
    @Query('store_id') storeId?: string,
    @Query('delivery_man_id') deliveryManId?: string,
  ) {
    return this.finance.listTransactions(offset, 20, {
      storeId: storeId ? Number(storeId) : undefined,
      deliveryManId: deliveryManId ? Number(deliveryManId) : undefined,
    });
  }
}
