import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import * as argon2 from 'argon2';
import { PrismaService } from '../../../core/prisma/prisma.service';
import {
  ADMIN_PERMISSIONS,
  ALL_ADMIN_PERMISSIONS,
} from '../../../common/auth/permissions';
import { AdminAuditService } from './admin-audit.service';

/**
 * Admin staff and roles. Only valid permission codes are accepted. System roles (seeded)
 * cannot be deleted. Super-admin accounts can only be created/removed by another super
 * admin (enforced in the controller via the super-admin bypass + explicit flag).
 */
@Injectable()
export class AdminStaffService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AdminAuditService,
  ) {}

  permissionCatalogue(): Record<string, string> {
    return ADMIN_PERMISSIONS;
  }

  // ---- roles ----

  async listRoles(): Promise<unknown[]> {
    const rows = await this.prisma.adminRole.findMany({ orderBy: { id: 'asc' } });
    return rows.map((r) => ({
      id: r.id,
      name: r.name,
      description: r.description,
      permissions: r.permissions,
      is_system: r.isSystem,
      status: r.status,
    }));
  }

  async createRole(
    adminId: number,
    name: string,
    description: string | undefined,
    permissions: string[],
  ): Promise<{ message: string; id: number }> {
    this.assertPermissions(permissions);
    const exists = await this.prisma.adminRole.findUnique({ where: { name } });
    if (exists) {
      throw new ConflictException({
        message: 'A role with this name already exists',
        errors: [{ code: 'name', message: 'Role already exists' }],
      });
    }
    const role = await this.prisma.adminRole.create({
      data: { name, description: description ?? null, permissions },
    });
    await this.audit.record({
      adminId,
      action: 'role.create',
      subjectType: 'admin_role',
      subjectId: role.id,
    });
    return { message: 'Role created', id: role.id };
  }

  async updateRole(
    adminId: number,
    id: number,
    body: { name?: string; description?: string; permissions?: string[]; status?: boolean },
  ): Promise<{ message: string }> {
    if (body.permissions) this.assertPermissions(body.permissions);
    const role = await this.prisma.adminRole.findUnique({ where: { id } });
    if (!role) {
      throw new NotFoundException({
        message: 'Role not found',
        errors: [{ code: 'not_found', message: 'Role not found' }],
      });
    }
    await this.prisma.adminRole.update({
      where: { id },
      data: {
        name: body.name,
        description: body.description,
        permissions: body.permissions,
        status: body.status,
      },
    });
    await this.audit.record({
      adminId,
      action: 'role.update',
      subjectType: 'admin_role',
      subjectId: id,
    });
    return { message: 'Role updated' };
  }

  async deleteRole(adminId: number, id: number): Promise<{ message: string }> {
    const role = await this.prisma.adminRole.findUnique({ where: { id } });
    if (!role) {
      throw new NotFoundException({
        message: 'Role not found',
        errors: [{ code: 'not_found', message: 'Role not found' }],
      });
    }
    if (role.isSystem) {
      throw new BadRequestException({
        message: 'System roles cannot be deleted',
        errors: [{ code: 'role', message: 'System role' }],
      });
    }
    const inUse = await this.prisma.admin.count({ where: { adminRoleId: id } });
    if (inUse > 0) {
      throw new BadRequestException({
        message: 'This role is assigned to staff',
        errors: [{ code: 'role', message: 'Role in use' }],
      });
    }
    await this.prisma.adminRole.delete({ where: { id } });
    await this.audit.record({
      adminId,
      action: 'role.delete',
      subjectType: 'admin_role',
      subjectId: id,
    });
    return { message: 'Role deleted' };
  }

  // ---- staff ----

  async listStaff(): Promise<unknown[]> {
    const rows = await this.prisma.admin.findMany({
      where: { deletedAt: null },
      include: { role: true },
      orderBy: { id: 'asc' },
    });
    return rows.map((a) => ({
      id: a.id,
      f_name: a.fName,
      l_name: a.lName,
      email: a.email,
      phone: a.phone,
      is_super_admin: a.isSuperAdmin,
      role: a.role ? { id: a.role.id, name: a.role.name } : null,
      status: a.status,
      zone_id: a.zoneId,
    }));
  }

  async createStaff(
    adminId: number,
    body: {
      f_name: string;
      l_name?: string;
      email: string;
      phone?: string;
      password: string;
      role_id?: number;
      zone_id?: number;
    },
  ): Promise<{ message: string; id: number }> {
    const email = body.email.trim().toLowerCase();
    const exists = await this.prisma.admin.findUnique({ where: { email } });
    if (exists) {
      throw new ConflictException({
        message: 'An admin with this email already exists',
        errors: [{ code: 'email', message: 'Email already exists' }],
      });
    }
    const staff = await this.prisma.admin.create({
      data: {
        fName: body.f_name,
        lName: body.l_name ?? null,
        email,
        phone: body.phone ?? null,
        password: await argon2.hash(body.password, { type: argon2.argon2id }),
        adminRoleId: body.role_id ?? null,
        zoneId: body.zone_id ?? null,
      },
    });
    await this.audit.record({
      adminId,
      action: 'staff.create',
      subjectType: 'admin',
      subjectId: staff.id,
    });
    return { message: 'Staff created', id: staff.id };
  }

  async updateStaff(
    adminId: number,
    id: number,
    body: {
      f_name?: string;
      l_name?: string;
      role_id?: number;
      status?: boolean;
      zone_id?: number;
      password?: string;
    },
  ): Promise<{ message: string }> {
    const staff = await this.prisma.admin.findUnique({ where: { id } });
    if (!staff) {
      throw new NotFoundException({
        message: 'Staff not found',
        errors: [{ code: 'not_found', message: 'Staff not found' }],
      });
    }
    await this.prisma.admin.update({
      where: { id },
      data: {
        fName: body.f_name,
        lName: body.l_name,
        adminRoleId: body.role_id,
        status: body.status,
        zoneId: body.zone_id,
        ...(body.password
          ? { password: await argon2.hash(body.password, { type: argon2.argon2id }) }
          : {}),
      },
    });
    await this.audit.record({
      adminId,
      action: 'staff.update',
      subjectType: 'admin',
      subjectId: id,
    });
    return { message: 'Staff updated' };
  }

  async deleteStaff(adminId: number, id: number): Promise<{ message: string }> {
    const staff = await this.prisma.admin.findUnique({ where: { id } });
    if (!staff) {
      throw new NotFoundException({
        message: 'Staff not found',
        errors: [{ code: 'not_found', message: 'Staff not found' }],
      });
    }
    if (staff.isSuperAdmin) {
      throw new BadRequestException({
        message: 'A super admin cannot be removed here',
        errors: [{ code: 'staff', message: 'Cannot remove super admin' }],
      });
    }
    await this.prisma.admin.update({
      where: { id },
      data: { deletedAt: new Date(), status: false },
    });
    await this.audit.record({
      adminId,
      action: 'staff.delete',
      subjectType: 'admin',
      subjectId: id,
    });
    return { message: 'Staff removed' };
  }

  private assertPermissions(permissions: string[]): void {
    const invalid = permissions.filter(
      (p) => p !== '*' && !ALL_ADMIN_PERMISSIONS.includes(p as never),
    );
    if (invalid.length) {
      throw new BadRequestException({
        message: 'Unknown permission(s)',
        errors: invalid.map((p) => ({ code: 'permission', message: p })),
      });
    }
  }
}
