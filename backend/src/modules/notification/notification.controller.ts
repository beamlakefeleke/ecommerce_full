import { Controller, Get } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/auth/auth.decorators';
import { AuthUser } from '../../common/auth/jwt.strategy';
import { ZoneContext, ZoneCtx } from '../../common/context/zone-context';
import { NotificationService } from './notification.service';

/**
 * Notification route mirrors the Flutter notification data source (under /api/v1, bearer):
 *   GET /customer/notifications
 */
@ApiTags('notification')
@ApiBearerAuth()
@Controller('customer')
export class NotificationController {
  constructor(private readonly notifications: NotificationService) {}

  @Get('notifications')
  @ApiOperation({ summary: 'List notifications for the customer (+ zone/broadcasts)' })
  getNotifications(
    @CurrentUser() user: AuthUser,
    @ZoneCtx() ctx: ZoneContext,
  ) {
    return this.notifications.getNotifications(user.id, ctx);
  }
}
