import {
  Body,
  Controller,
  DefaultValuePipe,
  Get,
  Param,
  ParseIntPipe,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { ApprovalSubjectType } from '@prisma/client';
import { Actor, Permission } from '../../../common/auth/actor.decorator';
import { CurrentUser } from '../../../common/auth/auth.decorators';
import { AuthUser } from '../../../common/auth/actor.types';
import { ADMIN_PERMISSIONS as P } from '../../../common/auth/permissions';
import { AdminApprovalService } from '../services/admin-approval.service';

/**
 * Admin approval queue: vendors, store changes, drivers, items and paid ads. Reviewers
 * approve, reject with a reason, or request more documents. Permission depends on the
 * subject, but the queue/detail reads require the broad document-view permission.
 */
@ApiTags('admin-approval')
@ApiBearerAuth()
@Actor('admin')
@Controller('admin/approvals')
export class AdminApprovalController {
  constructor(private readonly approvals: AdminApprovalService) {}

  @Permission(P.DOCUMENT_VIEW)
  @Get()
  @ApiOperation({ summary: 'Approval queue' })
  @ApiQuery({ name: 'subject_type', required: false })
  @ApiQuery({ name: 'status', required: false })
  @ApiQuery({ name: 'offset', required: false })
  queue(
    @Query('status', new DefaultValuePipe('pending')) status: string,
    @Query('offset', new DefaultValuePipe(1), ParseIntPipe) offset: number,
    @Query('subject_type') subjectType?: string,
  ) {
    return this.approvals.queue(
      subjectType as ApprovalSubjectType | undefined,
      status,
      offset,
    );
  }

  @Permission(P.DOCUMENT_VIEW)
  @Get(':id')
  @ApiOperation({ summary: 'Approval request detail (with signed document links)' })
  detail(@Param('id', ParseIntPipe) id: number) {
    return this.approvals.detail(id);
  }

  @Permission(P.VENDOR_APPROVE)
  @Post(':id/approve')
  @ApiOperation({ summary: 'Approve a request' })
  approve(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseIntPipe) id: number,
    @Body('note') note?: string,
  ) {
    return this.approvals.approve(id, user.id, note);
  }

  @Permission(P.VENDOR_APPROVE)
  @Post(':id/reject')
  @ApiOperation({ summary: 'Reject a request with a reason' })
  reject(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseIntPipe) id: number,
    @Body('reason') reason: string,
  ) {
    return this.approvals.reject(id, user.id, reason);
  }

  @Permission(P.VENDOR_APPROVE)
  @Post(':id/request-info')
  @ApiOperation({ summary: 'Ask the applicant for more documents' })
  requestInfo(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseIntPipe) id: number,
    @Body('note') note: string,
  ) {
    return this.approvals.requestMoreInfo(id, user.id, note);
  }
}
