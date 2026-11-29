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
import { CurrentUser, Public } from '../../common/auth/auth.decorators';
import { AuthUser } from '../../common/auth/jwt.strategy';
import { WalletService } from './wallet.service';
import { AddFundDto } from './dto/add-fund.dto';

/**
 * Wallet routes mirror the Flutter wallet data source (under /api/v1):
 *   GET  /customer/wallet/transactions?offset=&type=   (bearer)
 *   GET  /customer/wallet/bonuses                        (public offers)
 *   POST /customer/wallet/add-fund                       (bearer)
 */
@ApiTags('wallet')
@Controller('customer/wallet')
export class WalletController {
  constructor(private readonly wallet: WalletService) {}

  @ApiBearerAuth()
  @Get('transactions')
  @ApiOperation({ summary: 'Paginated wallet transactions' })
  @ApiQuery({ name: 'offset', required: false })
  @ApiQuery({ name: 'type', required: false })
  transactions(
    @CurrentUser() user: AuthUser,
    @Query('offset', new DefaultValuePipe(1), ParseIntPipe) offset: number,
    @Query('type', new DefaultValuePipe('all')) type: string,
  ) {
    return this.wallet.getTransactions(user.id, offset, type);
  }

  @Public()
  @Get('bonuses')
  @ApiOperation({ summary: 'Active wallet add-fund bonus offers' })
  bonuses() {
    return this.wallet.getBonuses();
  }

  @ApiBearerAuth()
  @Post('add-fund')
  @ApiOperation({ summary: 'Start an add-fund payment; returns a redirect link' })
  addFund(@CurrentUser() user: AuthUser, @Body() dto: AddFundDto) {
    return this.wallet.addFund(user.id, dto);
  }
}
