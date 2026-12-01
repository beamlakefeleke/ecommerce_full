import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import * as argon2 from 'argon2';
import { PrismaService } from '../../../core/prisma/prisma.service';
import { ALL_VENDOR_PERMISSIONS } from '../../../common/auth/permissions';

/**
 * Vendor staff and roles. The owner creates roles (a name + a set of permission codes)
 * and employees who hold a role. Only codes from the vendor permission catalogue are
 * accepted. Employees are scoped to the owner's store.
 */
@Injectable()
export class VendorStaffService {
  constructor(private readonly prisma: PrismaService) {}

  availablePermissions(): string[] {
    return ALL_VENDOR_PERMISSIONS;
  }

  // ---- roles ----

  async listRoles(vendorId: number): Promise<unknown[]> {
    const rows = await this.prisma.vendorRole.findMany({
      where: { vendorId },
      orderBy: { id: 'asc' },
    });
    return rows.map((r) => ({
      id: r.id,
      name: r.name,
      permissions: r.permissions,
    }));
  }

  async createRole(
    vendorId: number,
    name: string,
    permissions: string[],
  ): Promise<{ message: string; id: number }> {
    this.assertPermissions(permissions);
    const exists = await this.prisma.vendorRole.findFirst({
      where: { vendorId, name },
    });
    if (exists) {
      throw new ConflictException({
        message: 'A role with this name already exists',
        errors: [{ code: 'name', message: 'Role name already exists' }],
      });
    }
    const role = await this.prisma.vendorRole.create({
      data: { vendorId, name, permissions },
    });
    return { message: 'Role created', id: role.id };
  }

  async updateRole(
    vendorId: number,
    roleId: number,
    name: string | undefined,
    permissions: string[] | undefined,
  ): Promise<{ message: string }> {
    if (permissions) this.assertPermissions(permissions);
    await this.ownRole(vendorId, roleId);
    await this.prisma.vendorRole.update({
      where: { id: roleId },
      data: { name, permissions },
    });
    return { message: 'Role updated' };
  }

  async deleteRole(
    vendorId: number,
    roleId: number,
  ): Promise<{ message: string }> {
    await this.ownRole(vendorId, roleId);
    const inUse = await this.prisma.vendorEmployee.count({
      where: { vendorRoleId: roleId },
    });
    if (inUse > 0) {
      throw new BadRequestException({
        message: 'This role is assigned to employees',
        errors: [{ code: 'role', message: 'Role is in use' }],
      });
    }
    await this.prisma.vendorRole.delete({ where: { id: roleId } });
    return { message: 'Role deleted' };
  }

  // ---- employees ----

  async listEmployees(vendorId: number): Promise<unknown[]> {
    const rows = await this.prisma.vendorEmployee.findMany({
      where: { vendorId, deletedAt: null },
      include: { role: true },
      orderBy: { id: 'desc' },
    });
    return rows.map((e) => ({
      id: e.id,
      f_name: e.fName,
      l_name: e.lName,
      phone: e.phone,
      email: e.email,
      image: e.image,
      status: e.status,
      role: e.role ? { id: e.role.id, name: e.role.name } : null,
    }));
  }

  async createEmployee(
    vendorId: number,
    storeId: number,
    body: {
      f_name: string;
      l_name?: string;
      phone: string;
      email?: string;
      password: string;
      role_id?: number;
    },
  ): Promise<{ message: string; id: number }> {
    const clash = await this.prisma.vendorEmployee.findFirst({
      where: { OR: [{ phone: body.phone }, ...(body.email ? [{ email: body.email }] : [])] },
    });
    if (clash) {
      throw new ConflictException({
        message: 'An employee with this phone or email already exists',
        errors: [{ code: 'phone', message: 'Already exists' }],
      });
    }
    if (body.role_id) await this.ownRole(vendorId, body.role_id);

    const employee = await this.prisma.vendorEmployee.create({
      data: {
        vendorId,
        storeId,
        vendorRoleId: body.role_id ?? null,
        fName: body.f_name,
        lName: body.l_name ?? null,
        phone: body.phone,
        email: body.email ?? null,
        password: await argon2.hash(body.password, { type: argon2.argon2id }),
      },
    });
    return { message: 'Employee created', id: employee.id };
  }

  async updateEmployee(
    vendorId: number,
    employeeId: number,
    body: {
      f_name?: string;
      l_name?: string;
      role_id?: number;
      status?: boolean;
      password?: string;
    },
  ): Promise<{ message: string }> {
    await this.ownEmployee(vendorId, employeeId);
    if (body.role_id) await this.ownRole(vendorId, body.role_id);
    await this.prisma.vendorEmployee.update({
      where: { id: employeeId },
      data: {
        fName: body.f_name,
        lName: body.l_name,
        vendorRoleId: body.role_id,
        status: body.status,
        ...(body.password
          ? { password: await argon2.hash(body.password, { type: argon2.argon2id }) }
          : {}),
      },
    });
    return { message: 'Employee updated' };
  }

  async deleteEmployee(
    vendorId: number,
    employeeId: number,
  ): Promise<{ message: string }> {
    await this.ownEmployee(vendorId, employeeId);
    await this.prisma.vendorEmployee.update({
      where: { id: employeeId },
      data: { deletedAt: new Date(), status: false },
    });
    return { message: 'Employee removed' };
  }

  // ---- helpers ----

  private assertPermissions(permissions: string[]): void {
    const invalid = permissions.filter(
      (p) => !ALL_VENDOR_PERMISSIONS.includes(p as never),
    );
    if (invalid.length) {
      throw new BadRequestException({
        message: 'Unknown permission(s)',
        errors: invalid.map((p) => ({ code: 'permission', message: p })),
      });
    }
  }

  private async ownRole(vendorId: number, roleId: number): Promise<void> {
    const role = await this.prisma.vendorRole.findUnique({
      where: { id: roleId },
    });
    if (!role || role.vendorId !== vendorId) {
      throw new NotFoundException({
        message: 'Role not found',
        errors: [{ code: 'not_found', message: 'Role not found' }],
      });
    }
  }

  private async ownEmployee(
    vendorId: number,
    employeeId: number,
  ): Promise<void> {
    const employee = await this.prisma.vendorEmployee.findUnique({
      where: { id: employeeId },
    });
    if (!employee || employee.vendorId !== vendorId) {
      throw new NotFoundException({
        message: 'Employee not found',
        errors: [{ code: 'not_found', message: 'Employee not found' }],
      });
    }
  }
}
