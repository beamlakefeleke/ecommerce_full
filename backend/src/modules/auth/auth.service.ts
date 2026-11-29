import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as argon2 from 'argon2';
import { customAlphabet } from 'nanoid';
import { v4 as uuidv4 } from 'uuid';
import { Customer, Prisma, SocialMedium } from '@prisma/client';
import { PrismaService } from '../../core/prisma/prisma.service';
import { OtpService } from './services/otp.service';
import { TokenService } from './services/token.service';
import { SignUpDto } from './dto/sign-up.dto';
import { LoginDto } from './dto/login.dto';
import { SocialLoginDto } from './dto/social-login.dto';
import {
  ForgotPasswordDto,
  ResetPasswordDto,
  VerifyPhoneDto,
  VerifyTokenDto,
} from './dto/password.dto';

const refCodeGen = customAlphabet(
  'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789',
  10,
);

interface RequestMeta {
  ip?: string;
  userAgent?: string;
}

/**
 * Auth business logic. Reproduces the exact branches the Flutter client's
 * auth_repository_impl.dart interprets, and adds professional server-side pieces
 * (hashing, rotating refresh tokens, OTP, audit) without changing the wire contract.
 */
@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tokens: TokenService,
    private readonly otp: OtpService,
    private readonly config: ConfigService,
  ) {}

  private get verificationOn(): boolean {
    return this.config.get<boolean>('customerVerification') ?? false;
  }

  private async audit(
    event: string,
    data: {
      customerId?: number;
      phone?: string;
      success?: boolean;
      meta?: RequestMeta;
      extra?: Record<string, unknown>;
    },
  ): Promise<void> {
    await this.prisma.authAuditLog.create({
      data: {
        event,
        customerId: data.customerId,
        phone: data.phone,
        success: data.success ?? true,
        ip: data.meta?.ip,
        userAgent: data.meta?.userAgent,
        meta: (data.extra ?? undefined) as Prisma.InputJsonValue | undefined,
      },
    });
  }

  private async uniqueRefCode(): Promise<string> {
    for (let i = 0; i < 5; i++) {
      const code = refCodeGen();
      const exists = await this.prisma.customer.findUnique({
        where: { refCode: code },
      });
      if (!exists) return code;
    }
    return refCodeGen() + Date.now().toString(36).toUpperCase();
  }

  // ---- POST /auth/sign-up -> { token } ----
  async register(
    dto: SignUpDto,
    meta: RequestMeta,
  ): Promise<{ token: string; refresh_token: string }> {
    const existing = await this.prisma.customer.findFirst({
      where: {
        OR: [
          { phone: dto.phone },
          ...(dto.email ? [{ email: dto.email }] : []),
        ],
      },
    });
    if (existing) {
      throw new ConflictException({
        message: 'Account already exists',
        errors: [
          {
            code: existing.phone === dto.phone ? 'phone' : 'email',
            message: 'Already registered',
          },
        ],
      });
    }

    const passwordHash = await argon2.hash(dto.password);
    const customer = await this.prisma.customer.create({
      data: {
        fName: dto.f_name,
        lName: dto.l_name,
        phone: dto.phone,
        email: dto.email || null,
        password: passwordHash,
        refCode: await this.uniqueRefCode(),
        referredBy: dto.ref_code || null,
        isPhoneVerified: !this.verificationOn,
      },
    });

    if (this.verificationOn) {
      await this.otp.issue('phone_verification', dto.phone);
    }
    await this.audit('register', {
      customerId: customer.id,
      phone: dto.phone,
      meta,
    });

    const issued = await this.tokens.issue(customer.id, customer.phone, meta);
    return { token: issued.accessToken, refresh_token: issued.refreshToken };
  }

  // ---- POST /auth/login -> { token, is_phone_verified } ----
  async login(dto: LoginDto, meta: RequestMeta) {
    const customer = await this.prisma.customer.findUnique({
      where: { phone: dto.phone },
    });
    if (!customer || !customer.password) {
      await this.audit('login', {
        phone: dto.phone,
        success: false,
        meta,
      });
      throw new UnauthorizedException({
        message: 'Credentials do not match',
        errors: [{ code: 'auth-001', message: 'Credentials do not match' }],
      });
    }
    const valid = await argon2.verify(customer.password, dto.password);
    if (!valid) {
      await this.audit('login', {
        customerId: customer.id,
        phone: dto.phone,
        success: false,
        meta,
      });
      throw new UnauthorizedException({
        message: 'Credentials do not match',
        errors: [{ code: 'auth-001', message: 'Credentials do not match' }],
      });
    }

    if (dto.guest_id) {
      await this.mergeGuest(dto.guest_id, customer.id);
    }
    await this.audit('login', {
      customerId: customer.id,
      phone: dto.phone,
      meta,
    });

    const issued = await this.tokens.issue(customer.id, customer.phone, meta);
    return {
      token: issued.accessToken,
      refresh_token: issued.refreshToken,
      is_phone_verified: customer.isPhoneVerified ? 1 : 0,
    };
  }

  // ---- POST /auth/guest/request -> { guest_id } ----
  async guestLogin(fcmToken?: string): Promise<{ guest_id: string }> {
    const guest = await this.prisma.guest.create({
      data: { id: uuidv4(), fcmToken: fcmToken ?? null },
    });
    return { guest_id: guest.id };
  }

  private async mergeGuest(guestId: string, customerId: number): Promise<void> {
    const guest = await this.prisma.guest.findUnique({
      where: { id: guestId },
    });
    if (guest && !guest.mergedCustomer) {
      await this.prisma.guest.update({
        where: { id: guestId },
        data: { mergedCustomer: customerId },
      });
      // Cart/order merge is handled by those modules on their turn.
    }
  }

  // ---- POST /auth/social-login ----
  // Branches reproduce auth_repository_impl.loginWithSocialMedia:
  //  token present + verified         -> authenticated
  //  token present + unverified(on)   -> needs verification (returns token + phone)
  //  no token / email conflict (403)  -> needs registration (403 errors[0].code=email)
  async socialLogin(dto: SocialLoginDto, meta: RequestMeta) {
    const customer = await this.findSocialCustomer(dto);
    if (!customer) {
      // Signal "needs registration" exactly as the client detects it.
      throw new ForbiddenException({
        message: 'Account not found',
        errors: [{ code: 'email', message: 'Please complete registration' }],
      });
    }
    return this.finishSocial(customer, meta, dto.phone);
  }

  // ---- POST /auth/social-register ----
  async socialRegister(dto: SocialLoginDto, meta: RequestMeta) {
    let customer = await this.findSocialCustomer(dto);
    if (!customer) {
      if (!dto.phone && !dto.email) {
        throw new ForbiddenException({
          message: 'Phone or email required',
          errors: [{ code: 'phone', message: 'Phone or email required' }],
        });
      }
      customer = await this.prisma.customer.create({
        data: {
          email: dto.email || null,
          phone: dto.phone || `social_${dto.unique_id ?? uuidv4()}`,
          socialMedium: dto.medium as SocialMedium,
          socialUniqueId: dto.unique_id || null,
          refCode: await this.uniqueRefCode(),
          isPhoneVerified: !this.verificationOn,
        },
      });
      await this.audit('social-register', {
        customerId: customer.id,
        meta,
        extra: { medium: dto.medium },
      });
    }
    return this.finishSocial(customer, meta, dto.phone);
  }

  private async findSocialCustomer(
    dto: SocialLoginDto,
  ): Promise<Customer | null> {
    if (dto.unique_id) {
      const byUnique = await this.prisma.customer.findFirst({
        where: {
          socialMedium: dto.medium as SocialMedium,
          socialUniqueId: dto.unique_id,
        },
      });
      if (byUnique) return byUnique;
    }
    if (dto.email) {
      return this.prisma.customer.findUnique({ where: { email: dto.email } });
    }
    return null;
  }

  private async finishSocial(
    customer: Customer,
    meta: RequestMeta,
    phone?: string,
  ) {
    if (this.verificationOn && !customer.isPhoneVerified) {
      return {
        token: (await this.tokens.issue(customer.id, customer.phone, meta))
          .accessToken,
        is_phone_verified: 0,
        phone: customer.phone ?? phone ?? customer.email,
      };
    }
    const issued = await this.tokens.issue(customer.id, customer.phone, meta);
    await this.audit('social-login', { customerId: customer.id, meta });
    return {
      token: issued.accessToken,
      refresh_token: issued.refreshToken,
      is_phone_verified: 1,
    };
  }

  // ---- OTP / password flows (return { message }) ----
  async forgotPassword(
    dto: ForgotPasswordDto,
  ): Promise<{ message: string }> {
    const customer = await this.prisma.customer.findUnique({
      where: { phone: dto.phone },
    });
    if (!customer) {
      throw new NotFoundException({
        message: 'Account not found',
        errors: [{ code: 'not-found', message: 'Account not found' }],
      });
    }
    await this.otp.issue('password_reset', dto.phone);
    return { message: 'OTP sent successfully' };
  }

  async verifyToken(dto: VerifyTokenDto): Promise<{ message: string }> {
    const ok = await this.otp.verify(
      'password_reset',
      dto.phone,
      dto.reset_token,
    );
    if (!ok) {
      throw new UnauthorizedException({
        message: 'Invalid or expired code',
        errors: [{ code: 'otp', message: 'Invalid or expired code' }],
      });
    }
    const resetToken = await this.otp.issueResetToken(dto.phone);
    return { message: resetToken };
  }

  async resetPassword(dto: ResetPasswordDto): Promise<{ message: string }> {
    if (dto.password !== dto.confirm_password) {
      throw new UnauthorizedException({
        message: 'Passwords do not match',
        errors: [{ code: 'password', message: 'Passwords do not match' }],
      });
    }
    const valid = await this.otp.verifyResetToken(dto.phone, dto.reset_token);
    if (!valid) {
      throw new UnauthorizedException({
        message: 'Invalid or expired reset token',
        errors: [{ code: 'reset_token', message: 'Invalid or expired token' }],
      });
    }
    const customer = await this.prisma.customer.findUnique({
      where: { phone: dto.phone },
    });
    if (!customer) {
      throw new NotFoundException({
        message: 'Account not found',
        errors: [{ code: 'not-found', message: 'Account not found' }],
      });
    }
    const hash = await argon2.hash(dto.password);
    await this.prisma.customer.update({
      where: { id: customer.id },
      data: { password: hash },
    });
    await this.otp.consumeResetToken(dto.phone);
    await this.tokens.revokeAll(customer.id);
    await this.audit('reset-password', {
      customerId: customer.id,
      phone: dto.phone,
    });
    return { message: 'Password reset successfully' };
  }

  async verifyPhone(dto: VerifyPhoneDto): Promise<{ message: string }> {
    const ok = await this.otp.verify('phone_verification', dto.phone, dto.otp);
    if (!ok) {
      throw new UnauthorizedException({
        message: 'Invalid or expired OTP',
        errors: [{ code: 'otp', message: 'Invalid or expired OTP' }],
      });
    }
    await this.prisma.customer.updateMany({
      where: { phone: dto.phone },
      data: { isPhoneVerified: true },
    });
    return { message: 'Phone verified successfully' };
  }

  // ---- POST /auth/check-email -> { message } ----
  // The app reserves this URI; returns whether the email is free to register.
  async checkEmail(email: string): Promise<{ message: string }> {
    const existing = await this.prisma.customer.findUnique({
      where: { email },
    });
    if (existing) {
      throw new ConflictException({
        message: 'Email already registered',
        errors: [{ code: 'email', message: 'Email already registered' }],
      });
    }
    await this.otp.issue('email_verification', email);
    return { message: 'OTP sent successfully' };
  }

  // ---- POST /auth/verify-email -> { message } ----
  async verifyEmail(
    email: string,
    code: string,
  ): Promise<{ message: string }> {
    const ok = await this.otp.verify('email_verification', email, code);
    if (!ok) {
      throw new UnauthorizedException({
        message: 'Invalid or expired OTP',
        errors: [{ code: 'otp', message: 'Invalid or expired OTP' }],
      });
    }
    await this.prisma.customer.updateMany({
      where: { email },
      data: { isEmailVerified: true },
    });
    return { message: 'Email verified successfully' };
  }

  // ---- POST /customer/cm-firebase-token ----
  async updateFirebaseToken(
    customerId: number | undefined,
    token: string | undefined,
  ): Promise<Record<string, never>> {
    const value = token === '@' ? null : (token ?? null);
    if (customerId) {
      await this.prisma.customer.update({
        where: { id: customerId },
        data: { cmFirebaseToken: value },
      });
    }
    return {};
  }

  // ---- GET /customer/update-zone ----
  async updateZone(
    _customerId: number | undefined,
  ): Promise<Record<string, never>> {
    // Zone comes from the request's zoneId/lat/lng headers; persistence of the
    // customer's active zone is handled with the address module. No-op body matches
    // the client (it ignores the response).
    return {};
  }

  // ---- POST /auth/refresh ----
  async refresh(refreshToken: string, meta: RequestMeta) {
    const rotated = await this.tokens.rotate(refreshToken, meta);
    if (!rotated) {
      throw new UnauthorizedException({
        message: 'Invalid refresh token',
        errors: [{ code: 'refresh_token', message: 'Invalid refresh token' }],
      });
    }
    return {
      token: rotated.accessToken,
      refresh_token: rotated.refreshToken,
    };
  }

  // ---- POST /auth/logout ----
  async logout(customerId: number): Promise<{ message: string }> {
    await this.tokens.revokeAll(customerId);
    await this.prisma.customer.update({
      where: { id: customerId },
      data: { cmFirebaseToken: null },
    });
    await this.audit('logout', { customerId });
    return { message: 'Logged out' };
  }
}
