import {
  Body,
  Controller,
  Delete,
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
import { AdminSettingsService } from '../services/admin-settings.service';

/**
 * Admin settings: business settings (dispatch/driver/order/referral/tax), public app
 * config, HTML pages, order reasons, and app versions.
 */
@ApiTags('admin-settings')
@ApiBearerAuth()
@Actor('admin')
@Permission(P.SETTINGS_MANAGE)
@Controller('admin/settings')
export class AdminSettingsController {
  constructor(private readonly settings: AdminSettingsService) {}

  @Get('business')
  @ApiOperation({ summary: 'List business settings' })
  @ApiQuery({ name: 'group', required: false })
  business(@Query('group') group?: string) {
    return this.settings.listBusinessSettings(group);
  }

  @Put('business')
  @ApiOperation({ summary: 'Set a business setting' })
  setBusiness(
    @CurrentUser() u: AuthUser,
    @Body() body: { key: string; value: unknown; group?: string },
  ) {
    return this.settings.setBusinessSetting(u.id, body.key, body.value, body.group);
  }

  @Get('app-config')
  @ApiOperation({ summary: 'The public app config object' })
  appConfig() {
    return this.settings.getAppConfig();
  }

  @Put('app-config')
  @ApiOperation({ summary: 'Update the public app config' })
  updateAppConfig(
    @CurrentUser() u: AuthUser,
    @Body() body: Record<string, unknown>,
  ) {
    return this.settings.updateAppConfig(u.id, body);
  }

  @Get('pages')
  @ApiOperation({ summary: 'HTML pages (terms, privacy, ...)' })
  pages() {
    return this.settings.listPages();
  }

  @Put('pages')
  @ApiOperation({ summary: 'Create/update an HTML page' })
  upsertPage(
    @CurrentUser() u: AuthUser,
    @Body() body: { key: string; locale?: string; content: string },
  ) {
    return this.settings.upsertPage(u.id, body.key, body.locale ?? 'en', body.content);
  }

  @Get('order-reasons')
  @ApiOperation({ summary: 'Order cancellation / refund reasons' })
  orderReasons() {
    return this.settings.listOrderReasons();
  }

  @Post('order-reasons')
  @ApiOperation({ summary: 'Add an order reason' })
  addReason(
    @CurrentUser() u: AuthUser,
    @Body() body: { reason: string; kind: string },
  ) {
    return this.settings.createOrderReason(u.id, body.reason, body.kind);
  }

  @Delete('order-reasons/:id')
  @ApiOperation({ summary: 'Delete an order reason' })
  deleteReason(@CurrentUser() u: AuthUser, @Param('id', ParseIntPipe) id: number) {
    return this.settings.deleteOrderReason(u.id, id);
  }

  @Get('app-versions')
  @ApiOperation({ summary: 'App versions (force update)' })
  appVersions() {
    return this.settings.listAppVersions();
  }

  @Put('app-versions/:id')
  @ApiOperation({ summary: 'Update an app version' })
  updateAppVersion(
    @CurrentUser() u: AuthUser,
    @Param('id', ParseIntPipe) id: number,
    @Body()
    body: {
      minimum_version?: string;
      latest_version?: string;
      force_update?: boolean;
      download_url?: string;
    },
  ) {
    return this.settings.updateAppVersion(u.id, id, body);
  }
}
