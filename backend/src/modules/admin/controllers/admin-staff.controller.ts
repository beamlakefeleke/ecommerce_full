import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Post,
  Put,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Actor, Permission } from '../../../common/auth/actor.decorator';
import { CurrentUser } from '../../../common/auth/auth.decorators';
import { AuthUser } from '../../../common/auth/actor.types';
import { ADMIN_PERMISSIONS as P } from '../../../common/auth/permissions';
import { AdminStaffService } from '../services/admin-staff.service';

/**
 * Admin staff and roles. Role management needs role.manage; staff management needs
 * staff.manage. The permission catalogue is exposed so the admin web can build the
 * role editor.
 */
@ApiTags('admin-staff')
@ApiBearerAuth()
@Actor('admin')
@Controller('admin')
export class AdminStaffController {
  constructor(private readonly staff: AdminStaffService) {}

  @Permission(P.ROLE_MANAGE)
  @Get('permissions')
  @ApiOperation({ summary: 'Permission catalogue for the role editor' })
  permissions() {
    return { permissions: this.staff.permissionCatalogue() };
  }

  @Permission(P.ROLE_MANAGE)
  @Get('roles')
  @ApiOperation({ summary: 'List admin roles' })
  roles() {
    return this.staff.listRoles();
  }

  @Permission(P.ROLE_MANAGE)
  @Post('roles')
  @ApiOperation({ summary: 'Create an admin role' })
  createRole(
    @CurrentUser() u: AuthUser,
    @Body() body: { name: string; description?: string; permissions: string[] },
  ) {
    return this.staff.createRole(u.id, body.name, body.description, body.permissions ?? []);
  }

  @Permission(P.ROLE_MANAGE)
  @Put('roles/:id')
  @ApiOperation({ summary: 'Update an admin role' })
  updateRole(
    @CurrentUser() u: AuthUser,
    @Param('id', ParseIntPipe) id: number,
    @Body()
    body: { name?: string; description?: string; permissions?: string[]; status?: boolean },
  ) {
    return this.staff.updateRole(u.id, id, body);
  }

  @Permission(P.ROLE_MANAGE)
  @Delete('roles/:id')
  @ApiOperation({ summary: 'Delete an admin role' })
  deleteRole(@CurrentUser() u: AuthUser, @Param('id', ParseIntPipe) id: number) {
    return this.staff.deleteRole(u.id, id);
  }

  @Permission(P.STAFF_MANAGE)
  @Get('staff')
  @ApiOperation({ summary: 'List admin staff' })
  listStaff() {
    return this.staff.listStaff();
  }

  @Permission(P.STAFF_MANAGE)
  @Post('staff')
  @ApiOperation({ summary: 'Create an admin staff member' })
  createStaff(
    @CurrentUser() u: AuthUser,
    @Body()
    body: {
      f_name: string;
      l_name?: string;
      email: string;
      phone?: string;
      password: string;
      role_id?: number;
      zone_id?: number;
    },
  ) {
    return this.staff.createStaff(u.id, body);
  }

  @Permission(P.STAFF_MANAGE)
  @Put('staff/:id')
  @ApiOperation({ summary: 'Update an admin staff member' })
  updateStaff(
    @CurrentUser() u: AuthUser,
    @Param('id', ParseIntPipe) id: number,
    @Body()
    body: {
      f_name?: string;
      l_name?: string;
      role_id?: number;
      status?: boolean;
      zone_id?: number;
      password?: string;
    },
  ) {
    return this.staff.updateStaff(u.id, id, body);
  }

  @Permission(P.STAFF_MANAGE)
  @Delete('staff/:id')
  @ApiOperation({ summary: 'Remove an admin staff member' })
  deleteStaff(@CurrentUser() u: AuthUser, @Param('id', ParseIntPipe) id: number) {
    return this.staff.deleteStaff(u.id, id);
  }
}
