import { ConfigService } from '@nestjs/config';
import { ForbiddenException, UnauthorizedException } from '@nestjs/common';
import * as argon2 from 'argon2';
import { AuthService } from './auth.service';
import { PrismaService } from '@core/prisma/prisma.service';
import { TokenService } from './services/token.service';
import { OtpService } from './services/otp.service';

type Mock<T> = { [K in keyof T]: jest.Mock };

describe('AuthService', () => {
  let service: AuthService;
  let prisma: Mock<Partial<PrismaService>> & Record<string, any>;
  let tokens: Mock<Partial<TokenService>>;
  let otp: Mock<Partial<OtpService>>;
  let config: { get: jest.Mock };

  beforeEach(() => {
    prisma = {
      customer: {
        findFirst: jest.fn(),
        findUnique: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
        updateMany: jest.fn(),
      },
      guest: { create: jest.fn(), findUnique: jest.fn(), update: jest.fn() },
      authAuditLog: { create: jest.fn().mockResolvedValue({}) },
    } as any;
    tokens = {
      issue: jest.fn().mockResolvedValue({
        accessToken: 'access',
        refreshToken: 'refresh',
      }),
      rotate: jest.fn(),
      revokeAll: jest.fn().mockResolvedValue(undefined),
    } as any;
    otp = {
      issue: jest.fn().mockResolvedValue('123456'),
      verify: jest.fn(),
      issueResetToken: jest.fn().mockResolvedValue('resettoken'),
      verifyResetToken: jest.fn(),
      consumeResetToken: jest.fn().mockResolvedValue(undefined),
    } as any;
    config = { get: jest.fn().mockReturnValue(false) }; // customerVerification off

    service = new AuthService(
      prisma as unknown as PrismaService,
      tokens as unknown as TokenService,
      otp as unknown as OtpService,
      config as unknown as ConfigService,
    );
  });

  describe('register', () => {
    it('creates a customer and returns a token', async () => {
      prisma.customer.findFirst.mockResolvedValue(null);
      prisma.customer.findUnique.mockResolvedValue(null); // ref-code uniqueness
      prisma.customer.create.mockResolvedValue({ id: 1, phone: '0900' });

      const res = await service.register(
        {
          f_name: 'Sam',
          l_name: 'Doe',
          phone: '0900',
          password: 'secret12',
        } as any,
        {},
      );

      expect(res.token).toBe('access');
      expect(res.refresh_token).toBe('refresh');
      expect(prisma.customer.create).toHaveBeenCalled();
    });

    it('rejects a duplicate phone/email', async () => {
      prisma.customer.findFirst.mockResolvedValue({ id: 9, phone: '0900' });
      await expect(
        service.register(
          { f_name: 'X', phone: '0900', password: 'secret12' } as any,
          {},
        ),
      ).rejects.toBeDefined();
    });
  });

  describe('login', () => {
    it('returns token + is_phone_verified on valid credentials', async () => {
      const hash = await argon2.hash('secret12');
      prisma.customer.findUnique.mockResolvedValue({
        id: 1,
        phone: '0900',
        password: hash,
        isPhoneVerified: true,
      });

      const res = await service.login(
        { phone: '0900', password: 'secret12' } as any,
        {},
      );

      expect(res.token).toBe('access');
      expect(res.is_phone_verified).toBe(1);
    });

    it('throws on wrong password', async () => {
      const hash = await argon2.hash('other');
      prisma.customer.findUnique.mockResolvedValue({
        id: 1,
        phone: '0900',
        password: hash,
        isPhoneVerified: true,
      });
      await expect(
        service.login({ phone: '0900', password: 'secret12' } as any, {}),
      ).rejects.toBeInstanceOf(UnauthorizedException);
    });
  });

  describe('socialLogin', () => {
    it('throws 403 needs-registration when no matching account', async () => {
      prisma.customer.findFirst.mockResolvedValue(null);
      prisma.customer.findUnique.mockResolvedValue(null);
      await expect(
        service.socialLogin(
          { token: 't', medium: 'google', email: 'a@b.c' } as any,
          {},
        ),
      ).rejects.toBeInstanceOf(ForbiddenException);
    });

    it('authenticates an existing social account', async () => {
      prisma.customer.findUnique.mockResolvedValue({
        id: 2,
        phone: 'p',
        isPhoneVerified: true,
      });
      const res = await service.socialLogin(
        { token: 't', medium: 'google', email: 'a@b.c' } as any,
        {},
      );
      expect(res.is_phone_verified).toBe(1);
      expect(res.token).toBe('access');
    });
  });

  describe('guestLogin', () => {
    it('returns a guest_id', async () => {
      prisma.guest.create.mockResolvedValue({ id: 'guest-uuid' });
      const res = await service.guestLogin('fcm');
      expect(res.guest_id).toBe('guest-uuid');
    });
  });

  describe('verifyPhone', () => {
    it('marks the phone verified on a valid otp', async () => {
      otp.verify.mockResolvedValue(true);
      prisma.customer.updateMany.mockResolvedValue({ count: 1 });
      const res = await service.verifyPhone({ phone: '0900', otp: '123456' } as any);
      expect(res.message).toContain('verified');
    });

    it('throws on an invalid otp', async () => {
      otp.verify.mockResolvedValue(false);
      await expect(
        service.verifyPhone({ phone: '0900', otp: '000000' } as any),
      ).rejects.toBeInstanceOf(UnauthorizedException);
    });
  });
});
