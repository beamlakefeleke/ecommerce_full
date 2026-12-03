import {
  BadRequestException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import * as argon2 from 'argon2';
import { PrismaService } from '../../../core/prisma/prisma.service';
import { IssueMeta, TokenService } from '../../auth/services/token.service';
import { AdminChangePasswordDto, AdminLoginDto } from '../dto/admin-auth.dto';
import { AdminAuditService } from './admin-audit.service';
import { generateTotpSecret, totpUri, verifyTotp } from './totp.util';

/**
 * Admin / staff authentication. Verifies the password, then a TOTP code when the account
 * has 2FA enabled. Issues an actor='admin' token carrying the role id and super-admin
 * flag that the PermissionGuard uses. Logins are audited.
 */
@Injectable()
export class AdminAuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tokens: TokenService,
    private readonly audit: AdminAuditService,
  ) {}

  async login(dto: AdminLoginDto, meta: IssueMeta): Promise<unknown> {
    const email = dto.email.trim().toLowerCase();
    const admin = await this.prisma.admin.findUnique({ where: { email } });
    if (!admin || admin.deletedAt || !admin.status) {
      throw new UnauthorizedException(this.badCreds());
    }
    const ok = await argon2.verify(admin.password, dto.password);
    if (!ok) throw new UnauthorizedException(this.badCreds());

    if (admin.twoFactorEnabled) {
      if (!admin.twoFactorSecret || !verifyTotp(admin.twoFactorSecret, dto.otp ?? '')) {
        throw new UnauthorizedException({
          message: 'Two-factor code required or incorrect',
          errors: [{ code: '2fa', message: 'Invalid 2FA code' }],
        });
      }
    }

    await this.prisma.admin.update({
      where: { id: admin.id },
      data: { lastLoginAt: new Date(), lastLoginIp: meta.ip ?? null },
    });
    await this.audit.record({
      adminId: admin.id,
      action: 'admin.login',
      ip: meta.ip,
      userAgent: meta.userAgent,
    });

    const tokens = await this.tokens.issueFor(
      admin.id,
      {
        type: 'admin',
        roleId: admin.adminRoleId ?? undefined,
        isSuperAdmin: admin.isSuperAdmin,
      },
      meta,
    );
    const role = admin.adminRoleId
      ? await this.prisma.adminRole.findUnique({ where: { id: admin.adminRoleId } })
      : null;
    return {
      token: tokens.accessToken,
      refresh_token: tokens.refreshToken,
      admin: {
        id: admin.id,
        f_name: admin.fName,
        l_name: admin.lName,
        email: admin.email,
        image: admin.image,
        is_super_admin: admin.isSuperAdmin,
        role: role ? { id: role.id, name: role.name } : null, 
        permissions: admin.isSuperAdmin ? ['*'] : (role?.permissions ?? []),
        two_factor_enabled: admin.twoFactorEnabled,
      },
    };
  }

  async profile(adminId: number): Promise<Record<string, unknown>> {
    const admin = await this.prisma.admin.findUnique({
      where: { id: adminId },
      include: { role: true },
    });
    if (!admin) throw new UnauthorizedException(this.badCreds());
    return {
      id: admin.id,
      f_name: admin.fName,
      l_name: admin.lName,
      email: admin.email,
      phone: admin.phone,
      image: admin.image,
      is_super_admin: admin.isSuperAdmin,
      role: admin.role ? { id: admin.role.id, name: admin.role.name } : null,
      permissions: admin.isSuperAdmin ? ['*'] : (admin.role?.permissions ?? []),
      two_factor_enabled: admin.twoFactorEnabled,
      zone_id: admin.zoneId,
    };
  }

  async changePassword(
    adminId: number,
    dto: AdminChangePasswordDto,
  ): Promise<{ message: string }> {
    const admin = await this.prisma.admin.findUnique({ where: { id: adminId } });
    if (!admin) throw new UnauthorizedException(this.badCreds());
    const ok = await argon2.verify(admin.password, dto.current_password);
    if (!ok) {
      throw new UnauthorizedException({
        message: 'Current password is incorrect',
        errors: [{ code: 'password', message: 'Current password is incorrect' }],
      });
    }
    await this.prisma.admin.update({
      where: { id: adminId },
      data: {
        password: await argon2.hash(dto.new_password, { type: argon2.argon2id }),
      },
    });
    await this.tokens.revokeAllFor('admin', adminId);
    return { message: 'Password changed. Please log in again.' };
  }

  async logout(adminId: number): Promise<{ message: string }> {
    await this.tokens.revokeAllFor('admin', adminId);
    return { message: 'Logged out' };
  }

  /** Begin 2FA enrollment: generate and persist (inactive) secret + provisioning URI. */
  async setupTwoFactor(adminId: number): Promise<{ secret: string; uri: string }> {
    const admin = await this.prisma.admin.findUnique({ where: { id: adminId } });
    if (!admin) throw new UnauthorizedException(this.badCreds());
    const secret = generateTotpSecret();
    await this.prisma.admin.update({
      where: { id: adminId },
      data: {
        twoFactorSecret: secret,
        twoFactorEnabled: false,
      },
    });
    return { secret, uri: totpUri(secret, admin.email) };
  }

  /** Confirm enrollment with a code; only then does 2FA take effect at login. */
  async enableTwoFactor(adminId: number, otp: string): Promise<{ message: string }> {
    const admin = await this.prisma.admin.findUnique({ where: { id: adminId } });
    if (!admin || !admin.twoFactorSecret) {
      throw new BadRequestException({
        message: 'Start the setup first',
        errors: [{ code: '2fa', message: 'No pending enrollment' }],
      });
    }
    if (!verifyTotp(admin.twoFactorSecret, otp)) {
      throw new UnauthorizedException({
        message: 'Invalid two-factor code',
        errors: [{ code: '2fa', message: 'Invalid code' }],
      });
    }
    await this.prisma.admin.update({
      where: { id: adminId },
      data: { twoFactorEnabled: true },
    });
    await this.audit.record({ adminId, action: 'admin.2fa_enabled' });
    return { message: 'Two-factor authentication enabled' };
  }

  /** Turn 2FA off; requires the account password as proof of control. */
  async disableTwoFactor(adminId: number, password: string): Promise<{ message: string }> {
    const admin = await this.prisma.admin.findUnique({ where: { id: adminId } });
    if (!admin) throw new UnauthorizedException(this.badCreds());
    const ok = await argon2.verify(admin.password, password);
    if (!ok) {
      throw new UnauthorizedException({
        message: 'Password is incorrect',
        errors: [{ code: 'password', message: 'Password is incorrect' }],
      });
    }
    await this.prisma.admin.update({
      where: { id: adminId },
      data: { twoFactorEnabled: false, twoFactorSecret: null },
    });
    await this.audit.record({ adminId, action: 'admin.2fa_disabled' });
    return { message: 'Two-factor authentication disabled' };
  }

  private badCreds(): Prisma.InputJsonObject {
    return {
      message: 'Invalid email or password',
      errors: [{ code: 'auth', message: 'Invalid credentials' }],
    };
  }
}
