import {
  Controller,
  Get,
  ParseIntPipe,
  Query,
} from '@nestjs/common';
import { ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { Public } from '../../common/auth/auth.decorators';
import { PrismaService } from '../../core/prisma/prisma.service';
import { DmProfileService } from './services/dm-profile.service';

/**
 * Public driver endpoints the CUSTOMER app already calls:
 *   GET /get-vehicles                         -> [{ id, type }] for driver registration
 *   GET /delivery-man/last-location?order_id=  -> the assigned driver's last position
 */
@ApiTags('delivery-man-public')
@Controller()
export class DmPublicController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly profile: DmProfileService,
  ) {}

  @Public()
  @Get('get-vehicles')
  @ApiOperation({ summary: 'Driver vehicle types (registration dropdown)' })
  async vehicles() {
    const rows = await this.prisma.dmVehicle.findMany({
      where: { status: true },
      orderBy: { id: 'asc' },
    });
    return rows.map((v) => ({ id: v.id, type: v.type }));
  }

  @Public()
  @Get('delivery-man/last-location')
  @ApiOperation({ summary: 'Last known location of an order’s driver' })
  @ApiQuery({ name: 'order_id' })
  lastLocation(@Query('order_id', ParseIntPipe) orderId: number) {
    return this.profile.lastLocationForOrder(orderId);
  }
}
