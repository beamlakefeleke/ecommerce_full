import { Controller, Get } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public } from '../../common/auth/auth.decorators';
import { ZoneListService } from './zone.service';

/**
 * Public zone listing used by the vendor and driver registration forms.
 * Matches the client constant zoneListUri = '/api/v1/zone/list'.
 */
@ApiTags('zone')
@Controller('zone')
export class ZoneController {
  constructor(private readonly zones: ZoneListService) {}

  @Public()
  @Get('list')
  @ApiOperation({ summary: 'List active zones with coverage polygons' })
  list() {
    return this.zones.list();
  }
}
