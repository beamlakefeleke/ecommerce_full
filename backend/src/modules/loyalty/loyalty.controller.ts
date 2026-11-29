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
import { CurrentUser } from '../../common/auth/auth.decorators';
import { AuthUser } from '../../common/auth/jwt.strategy';
import { LoyaltyService } from './loyalty.service';
import { PointTransferDto } from './dto/point-transfer.dto';

/**
 * Loyalty routes mirror the Flutter loyalty data source (under /api/v1, bearer auth):
 *   GET  /customer/loyalty-point/transactions?offset=
 *   POST /customer/loyalty-point/point-transfer { point }
 */
@ApiTags('loyalty')
@ApiBearerAuth()
@Controller('customer/loyalty-point')
export class LoyaltyController {
  constructor(private readonly loyalty: LoyaltyService) {}

  @Get('transactions')
  @ApiOperation({ summary: 'Paginated loyalty-point transactions' })
  @ApiQuery({ name: 'offset', required: false })
  @ApiQuery({ name: 'limit', required: false })
  transactions(
    @CurrentUser() user: AuthUser,
    @Query('offset', new DefaultValuePipe(1), ParseIntPipe) offset: number,
  ) {
    return this.loyalty.getTransactions(user.id, offset);
  }

  @Post('point-transfer')
  @ApiOperation({ summary: 'Convert loyalty points to wallet balance' })
  pointTransfer(
    @CurrentUser() user: AuthUser,
    @Body() dto: PointTransferDto,
  ) {
    return this.loyalty.pointToWallet(user.id, dto.point);
  }
}
