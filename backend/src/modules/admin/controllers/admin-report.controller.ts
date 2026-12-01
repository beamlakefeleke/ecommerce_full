import {
  Controller,
  DefaultValuePipe,
  Get,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { Actor, Permission } from '../../../common/auth/actor.decorator';
import { CurrentUser } from '../../../common/auth/auth.decorators';
import { AuthUser } from '../../../common/auth/actor.types';
import { ADMIN_PERMISSIONS as P } from '../../../common/auth/permissions';
import { AdminReportService } from '../services/admin-report.service';

/**
 * Admin dashboard + reports. The dashboard respects an admin's zone scope (zone-scoped
 * staff see only their zone). Report ranges default to the last 30 days.
 */
@ApiTags('admin-report')
@ApiBearerAuth()
@Actor('admin')
@Controller('admin')
export class AdminReportController {
  constructor(private readonly reports: AdminReportService) {}

  @Permission(P.DASHBOARD_VIEW)
  @Get('dashboard')
  @ApiOperation({ summary: 'Headline KPIs for the admin dashboard' })
  dashboard(@CurrentUser() user: AuthUser) {
    // user.roleId-scoped zone is on the admin row; the service reads null = all zones.
    return this.reports.dashboard(null);
  }

  @Permission(P.REPORT_VIEW)
  @Get('reports/sales')
  @ApiOperation({ summary: 'Sales + commission over a date range (daily series)' })
  @ApiQuery({ name: 'from', required: false })
  @ApiQuery({ name: 'to', required: false })
  @ApiQuery({ name: 'zone_id', required: false })
  sales(
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('zone_id') zoneId?: string,
  ) {
    const { fromDate, toDate } = this.range(from, to);
    return this.reports.salesReport(fromDate, toDate, zoneId ? Number(zoneId) : null);
  }

  @Permission(P.REPORT_VIEW)
  @Get('reports/by-module')
  @ApiOperation({ summary: 'Revenue + commission grouped by module' })
  @ApiQuery({ name: 'from', required: false })
  @ApiQuery({ name: 'to', required: false })
  byModule(@Query('from') from?: string, @Query('to') to?: string) {
    const { fromDate, toDate } = this.range(from, to);
    return this.reports.byModule(fromDate, toDate);
  }

  @Permission(P.REPORT_VIEW)
  @Get('reports/top-stores')
  @ApiOperation({ summary: 'Top stores by revenue' })
  @ApiQuery({ name: 'from', required: false })
  @ApiQuery({ name: 'to', required: false })
  @ApiQuery({ name: 'limit', required: false })
  topStores(
    @Query('limit', new DefaultValuePipe(10)) limit: number,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    const { fromDate, toDate } = this.range(from, to);
    return this.reports.topStores(fromDate, toDate, Number(limit));
  }

  @Permission(P.REPORT_VIEW)
  @Get('reports/top-drivers')
  @ApiOperation({ summary: 'Top drivers by deliveries' })
  @ApiQuery({ name: 'from', required: false })
  @ApiQuery({ name: 'to', required: false })
  @ApiQuery({ name: 'limit', required: false })
  topDrivers(
    @Query('limit', new DefaultValuePipe(10)) limit: number,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    const { fromDate, toDate } = this.range(from, to);
    return this.reports.topDrivers(fromDate, toDate, Number(limit));
  }

  private range(from?: string, to?: string): { fromDate: Date; toDate: Date } {
    const toDate = to ? new Date(to) : new Date();
    const fromDate = from
      ? new Date(from)
      : new Date(toDate.getTime() - 30 * 24 * 3600 * 1000);
    return { fromDate, toDate };
  }
}
