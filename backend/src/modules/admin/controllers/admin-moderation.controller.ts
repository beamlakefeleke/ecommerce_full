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
import { Actor, Permission } from '../../../common/auth/actor.decorator';
import { CurrentUser } from '../../../common/auth/auth.decorators';
import { AuthUser } from '../../../common/auth/actor.types';
import { ADMIN_PERMISSIONS as P } from '../../../common/auth/permissions';
import { AdminModerationService } from '../services/admin-moderation.service';

/** Admin moderation + support: reported listings, review hide, item force-delete, tickets. */
@ApiTags('admin-moderation')
@ApiBearerAuth()
@Actor('admin')
@Controller('admin')
export class AdminModerationController {
  constructor(private readonly svc: AdminModerationService) {}

  // reported listings
  @Permission(P.REPORTED_LISTING_MANAGE) @Get('reports')
  @ApiOperation({ summary: 'List reported listings' })
  @ApiQuery({ name: 'status', required: false })
  @ApiQuery({ name: 'offset', required: false })
  reports(
    @Query('offset', new DefaultValuePipe(1), ParseIntPipe) offset: number,
    @Query('status') status?: string,
  ) {
    return this.svc.listReports(status, offset);
  }

  @Permission(P.REPORTED_LISTING_MANAGE) @Put('reports/:id/resolve')
  @ApiOperation({ summary: 'Resolve a report (dismiss / hide item / action taken)' })
  resolve(
    @CurrentUser() u: AuthUser,
    @Param('id', ParseIntPipe) id: number,
    @Body() body: { action: 'dismiss' | 'hide_item' | 'action_taken'; resolution?: string },
  ) {
    return this.svc.resolveReport(u.id, id, body.action, body.resolution);
  }

  @Permission(P.REPORTED_LISTING_MANAGE) @Put('reviews/:id/hide')
  @ApiOperation({ summary: 'Hide / unhide a review' })
  hideReview(
    @CurrentUser() u: AuthUser,
    @Param('id', ParseIntPipe) id: number,
    @Body('hidden') hidden: boolean,
  ) {
    return this.svc.hideReview(u.id, id, hidden);
  }

  // permanent item delete (admin only)
  @Permission(P.ITEM_FORCE_DELETE) @Delete('items/:id')
  @ApiOperation({ summary: 'Permanently delete an item' })
  forceDeleteItem(@CurrentUser() u: AuthUser, @Param('id', ParseIntPipe) id: number) {
    return this.svc.permanentlyDeleteItem(u.id, id);
  }

  // item oversight (list / status summary / restore)
  @Permission(P.ITEM_VIEW) @Get('items')
  @ApiOperation({ summary: 'All items across stores (filter by status / store / trash)' })
  @ApiQuery({ name: 'approval_status', required: false })
  @ApiQuery({ name: 'store_id', required: false })
  @ApiQuery({ name: 'search', required: false })
  @ApiQuery({ name: 'trash', required: false })
  @ApiQuery({ name: 'offset', required: false })
  listItems(
    @Query('offset', new DefaultValuePipe(1), ParseIntPipe) offset: number,
    @Query('approval_status') approvalStatus?: string,
    @Query('store_id') storeId?: string,
    @Query('search') search?: string,
    @Query('trash') trash?: string,
  ) {
    return this.svc.listItems(
      {
        approvalStatus,
        storeId: storeId ? Number(storeId) : undefined,
        search,
        trash: trash === '1',
      },
      offset,
    );
  }

  @Permission(P.ITEM_VIEW) @Get('items/status-summary')
  @ApiOperation({ summary: 'Item counts by approval / stock / trash status' })
  itemStatusSummary() {
    return this.svc.itemStatusSummary();
  }

  @Permission(P.ITEM_MANAGE) @Post('items/:id/restore')
  @ApiOperation({ summary: 'Restore a soft-deleted item from trash' })
  restoreItem(@CurrentUser() u: AuthUser, @Param('id', ParseIntPipe) id: number) {
    return this.svc.restoreItem(u.id, id);
  }

  // support tickets
  @Permission(P.SUPPORT_MANAGE) @Get('tickets')
  @ApiOperation({ summary: 'List support tickets' })
  @ApiQuery({ name: 'status', required: false })
  @ApiQuery({ name: 'offset', required: false })
  tickets(
    @Query('offset', new DefaultValuePipe(1), ParseIntPipe) offset: number,
    @Query('status') status?: string,
  ) {
    return this.svc.listTickets(status, offset);
  }

  @Permission(P.SUPPORT_MANAGE) @Get('tickets/:id')
  @ApiOperation({ summary: 'Ticket detail + messages' })
  ticketDetail(@Param('id', ParseIntPipe) id: number) {
    return this.svc.ticketDetail(id);
  }

  @Permission(P.SUPPORT_MANAGE) @Post('tickets/:id/reply')
  @ApiOperation({ summary: 'Reply to a ticket (internal note optional)' })
  reply(
    @CurrentUser() u: AuthUser,
    @Param('id', ParseIntPipe) id: number,
    @Body() body: { message: string; is_internal?: boolean },
  ) {
    return this.svc.replyToTicket(u.id, id, body.message, body.is_internal ?? false);
  }

  @Permission(P.SUPPORT_MANAGE) @Put('tickets/:id/status')
  @ApiOperation({ summary: 'Change a ticket’s status' })
  ticketStatus(
    @CurrentUser() u: AuthUser,
    @Param('id', ParseIntPipe) id: number,
    @Body('status') status: string,
  ) {
    return this.svc.setTicketStatus(u.id, id, status);
  }
}
