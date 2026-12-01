import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Request } from 'express';
import { PrismaService } from '../../core/prisma/prisma.service';
import { REQUIRED_PERMISSIONS } from './actor.decorator';
import { AuthUser } from './actor.types';
import { WILDCARD_PERMISSION } from './permissions';

/**
 * Enforces @Permission(...) codes for admin staff and vendor employees. Runs after the
 * ActorGuard, so req.user is set. Bypassed by:
 *   - super admins (admins.is_super_admin), and admins with the '*' wildcard role,
 *   - vendor owners (type 'vendor'): full control of their own shop.
 *
 * Permissions are loaded per request from the role, so a permission the admin revokes
 * takes effect on the next call (nothing permission-related is cached in the token).
 */
@Injectable()
export class PermissionGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const required = this.reflector.getAllAndOverride<string[]>(
      REQUIRED_PERMISSIONS,
      [context.getHandler(), context.getClass()],
    );
    if (!required || required.length === 0) return true;

    const req = context.switchToHttp().getRequest<Request>();
    const user = req.user as AuthUser | undefined;
    if (!user) {
      throw new ForbiddenException({
        message: 'Permission denied',
        errors: [{ code: 'forbidden', message: 'Not authenticated' }],
      });
    }

    // Owner-level actors bypass fine-grained permission checks.
    if (user.type === 'admin' && user.isSuperAdmin) return true;
    if (user.type === 'vendor') return true;

    const permissions = await this.loadPermissions(user);
    if (permissions.includes(WILDCARD_PERMISSION)) return true;

    const missing = required.filter((p) => !permissions.includes(p));
    if (missing.length > 0) {
      throw new ForbiddenException({
        message: 'You do not have permission to perform this action',
        errors: missing.map((code) => ({
          code: 'permission',
          message: `Missing permission: ${code}`,
        })),
      });
    }
    // Cache on the request for handlers that want to read it.
    user.permissions = permissions;
    return true;
  }

  private async loadPermissions(user: AuthUser): Promise<string[]> {
    if (user.type === 'admin') {
      if (!user.roleId) return [];
      const role = await this.prisma.adminRole.findUnique({
        where: { id: user.roleId },
        select: { permissions: true, status: true },
      });
      return role && role.status ? role.permissions : [];
    }
    if (user.type === 'vendor_employee') {
      if (!user.roleId) return [];
      const role = await this.prisma.vendorRole.findUnique({
        where: { id: user.roleId },
        select: { permissions: true },
      });
      return role ? role.permissions : [];
    }
    return [];
  }
}
