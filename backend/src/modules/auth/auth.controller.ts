import {
  Body,
  Controller,
  Get,
  Post,
  Put,
  Req,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Request } from 'express';
import {
  CurrentUser,
  OptionalAuth,
  Public,
} from '../../common/auth/auth.decorators';
import { AuthUser } from '../../common/auth/jwt.strategy';
import { AuthService } from './auth.service';
import { SignUpDto } from './dto/sign-up.dto';
import { LoginDto } from './dto/login.dto';
import { GuestLoginDto } from './dto/guest-login.dto';
import { SocialLoginDto } from './dto/social-login.dto';
import {
  ForgotPasswordDto,
  ResetPasswordDto,
  VerifyPhoneDto,
  VerifyTokenDto,
} from './dto/password.dto';
import { FirebaseTokenDto } from './dto/firebase-token.dto';
import { RefreshDto } from './dto/refresh.dto';
import { CheckEmailDto, VerifyEmailDto } from './dto/email.dto';

function meta(req: Request) {
  return {
    ip: req.ip,
    userAgent: req.headers['user-agent'],
  };
}

@ApiTags('auth')
@Controller()
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  // ---------------- public auth endpoints ----------------

  @Public()
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post('auth/sign-up')
  @ApiOperation({ summary: 'Register a new customer' })
  register(@Body() dto: SignUpDto, @Req() req: Request) {
    return this.auth.register(dto, meta(req));
  }

  @Public()
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post('auth/login')
  @ApiOperation({ summary: 'Customer login (phone + password, optional guest merge)' })
  login(@Body() dto: LoginDto, @Req() req: Request) {
    return this.auth.login(dto, meta(req));
  }

  @Public()
  @Post('auth/guest/request')
  @ApiOperation({ summary: 'Issue a guest id for anonymous browsing/cart' })
  guest(@Body() dto: GuestLoginDto) {
    return this.auth.guestLogin(dto.fcm_token);
  }

  @Public()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('auth/social-login')
  @ApiOperation({ summary: 'Login with Google/Facebook/Apple' })
  socialLogin(@Body() dto: SocialLoginDto, @Req() req: Request) {
    return this.auth.socialLogin(dto, meta(req));
  }

  @Public()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('auth/social-register')
  @ApiOperation({ summary: 'Register with a social provider' })
  socialRegister(@Body() dto: SocialLoginDto, @Req() req: Request) {
    return this.auth.socialRegister(dto, meta(req));
  }

  // ---------------- OTP / password flows ----------------

  @Public()
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post('auth/forgot-password')
  @ApiOperation({ summary: 'Request a password-reset OTP by phone' })
  forgotPassword(@Body() dto: ForgotPasswordDto) {
    return this.auth.forgotPassword(dto);
  }

  @Public()
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post('auth/verify-token')
  @ApiOperation({ summary: 'Verify a password-reset OTP; returns a reset token' })
  verifyToken(@Body() dto: VerifyTokenDto) {
    return this.auth.verifyToken(dto);
  }

  // Sent by the client as POST + _method:put; the override middleware rewrites to PUT.
  @Public()
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Put('auth/reset-password')
  @ApiOperation({ summary: 'Reset password with a verified reset token' })
  resetPassword(@Body() dto: ResetPasswordDto) {
    return this.auth.resetPassword(dto);
  }

  @Public()
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post('auth/verify-phone')
  @ApiOperation({ summary: 'Verify phone with an OTP' })
  verifyPhone(@Body() dto: VerifyPhoneDto) {
    return this.auth.verifyPhone(dto);
  }

  @Public()
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post('auth/check-email')
  @ApiOperation({ summary: 'Check email availability and send a verification OTP' })
  checkEmail(@Body() dto: CheckEmailDto) {
    return this.auth.checkEmail(dto.email);
  }

  @Public()
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post('auth/verify-email')
  @ApiOperation({ summary: 'Verify an email with an OTP' })
  verifyEmail(@Body() dto: VerifyEmailDto) {
    return this.auth.verifyEmail(dto.email, dto.otp);
  }

  // ---------------- professional additions ----------------

  @Public()
  @Post('auth/refresh')
  @ApiOperation({ summary: 'Rotate access/refresh tokens' })
  refresh(@Body() dto: RefreshDto, @Req() req: Request) {
    return this.auth.refresh(dto.refresh_token, meta(req));
  }

  @ApiBearerAuth()
  @Post('auth/logout')
  @ApiOperation({ summary: 'Revoke refresh tokens and clear push token' })
  logout(@CurrentUser() user: AuthUser) {
    return this.auth.logout(user.id);
  }

  // ---------------- customer session endpoints ----------------

  // Client sends POST + _method:put -> rewritten to PUT. Works for guest and customer.
  @OptionalAuth()
  @Put('customer/cm-firebase-token')
  @ApiOperation({ summary: 'Store/clear the FCM push token for this session' })
  firebaseToken(
    @Body() dto: FirebaseTokenDto,
    @CurrentUser() user: AuthUser | undefined,
  ) {
    return this.auth.updateFirebaseToken(user?.id, dto.cm_firebase_token);
  }

  @ApiBearerAuth()
  @Get('customer/update-zone')
  @ApiOperation({ summary: 'Refresh the customer active zone from request headers' })
  updateZone(@CurrentUser() user: AuthUser) {
    return this.auth.updateZone(user.id);
  }
}
