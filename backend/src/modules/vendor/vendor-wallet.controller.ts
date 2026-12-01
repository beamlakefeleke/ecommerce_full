import {
  Body,
  Controller,
  DefaultValuePipe,
  Get,
  ParseIntPipe,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { Actor, Permission } from '../../common/auth/actor.decorator';
import { CurrentUser } from '../../common/auth/auth.decorators';
import { AuthUser } from '../../common/auth/actor.types';
import { VENDOR_PERMISSIONS as VP } from '../../common/auth/permissions';
import { VendorWalletService } from './services/vendor-wallet.service';

/**
 * Vendor earnings wallet, payout accounts and withdrawals. Employees need wallet.view /
 * withdraw.request; the owner bypasses.
 */
@ApiTags('vendor-wallet')
@ApiBearerAuth()
@Actor('vendor')
@Controller('vendor')
export class VendorWalletController {
  constructor(private readonly wallet: VendorWalletService) {}

  private vendorId(user: AuthUser): number {
    return user.vendorId ?? user.id;
  }

  @Permission(VP.WALLET_VIEW)
  @Get('wallet')
  @ApiOperation({ summary: 'Wallet balance and totals' })
  getWallet(@CurrentUser() user: AuthUser) {
    return this.wallet.getWallet(this.vendorId(user));
  }

  @Permission(VP.WALLET_VIEW)
  @Get('wallet/transactions')
  @ApiOperation({ summary: 'Wallet ledger' })
  @ApiQuery({ name: 'offset', required: false })
  transactions(
    @CurrentUser() user: AuthUser,
    @Query('offset', new DefaultValuePipe(1), ParseIntPipe) offset: number,
  ) {
    return this.wallet.getTransactions(this.vendorId(user), offset);
  }

  @Get('withdraw-methods')
  @ApiOperation({ summary: 'Available withdraw methods' })
  methods() {
    return this.wallet.getWithdrawMethods();
  }

  @Permission(VP.WALLET_VIEW)
  @Get('payout-accounts')
  @ApiOperation({ summary: 'Saved payout accounts' })
  payoutAccounts(@CurrentUser() user: AuthUser) {
    return this.wallet.getPayoutAccounts(this.vendorId(user));
  }

  @Permission(VP.WITHDRAW_REQUEST)
  @Post('payout-accounts')
  @ApiOperation({ summary: 'Add a payout account' })
  addAccount(
    @CurrentUser() user: AuthUser,
    @Body() body: { method_id: number; details: Record<string, unknown> },
  ) {
    return this.wallet.addPayoutAccount(
      this.vendorId(user),
      Number(body.method_id),
      body.details ?? {},
    );
  }

  @Permission(VP.WALLET_VIEW)
  @Get('withdraw-requests')
  @ApiOperation({ summary: 'Withdrawal request history' })
  @ApiQuery({ name: 'offset', required: false })
  withdrawRequests(
    @CurrentUser() user: AuthUser,
    @Query('offset', new DefaultValuePipe(1), ParseIntPipe) offset: number,
  ) {
    return this.wallet.getWithdrawRequests(this.vendorId(user), offset);
  }

  @Permission(VP.WITHDRAW_REQUEST)
  @Post('withdraw-requests')
  @ApiOperation({ summary: 'Request a withdrawal' })
  requestWithdraw(
    @CurrentUser() user: AuthUser,
    @Body()
    body: { amount: number; payout_account_id?: number; note?: string },
  ) {
    return this.wallet.requestWithdraw(
      this.vendorId(user),
      Number(body.amount),
      body.payout_account_id ? Number(body.payout_account_id) : null,
      body.note ?? null,
    );
  }
}
