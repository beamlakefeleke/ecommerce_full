import {
  Controller,
  DefaultValuePipe,
  Get,
  ParseIntPipe,
  Query,
} from '@nestjs/common';
import { ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { Public } from '../../common/auth/auth.decorators';
import { ZoneContext, ZoneCtx } from '../../common/context/zone-context';
import { FlashSaleService } from './flash-sale.service';

/**
 * Flash-sale routes mirror the Flutter flash-sale data source (under /api/v1, public):
 *   GET /flash-sales
 *   GET /flash-sales/items?flash_sale_id=&offset=&limit=10
 */
@ApiTags('flash-sale')
@Controller('flash-sales')
export class FlashSaleController {
  constructor(private readonly flashSale: FlashSaleService) {}

  @Public()
  @Get()
  @ApiOperation({ summary: 'Current active flash sale for the module' })
  getFlashSale(@ZoneCtx() ctx: ZoneContext) {
    return this.flashSale.getFlashSale(ctx);
  }

  @Public()
  @Get('items')
  @ApiOperation({ summary: 'Paginated products of a flash sale' })
  @ApiQuery({ name: 'flash_sale_id' })
  @ApiQuery({ name: 'offset', required: false })
  @ApiQuery({ name: 'limit', required: false })
  getFlashSaleItems(
    @Query('flash_sale_id', ParseIntPipe) flashSaleId: number,
    @Query('offset', new DefaultValuePipe(1), ParseIntPipe) offset: number,
  ) {
    return this.flashSale.getFlashSaleItems(flashSaleId, offset);
  }
}
