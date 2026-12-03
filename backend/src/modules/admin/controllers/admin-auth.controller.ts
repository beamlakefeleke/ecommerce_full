import { Body, Controller, Get, Post, Put, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Request } from 'express';
import { CurrentUser, Public } from '../../../common/auth/auth.decorators';
import { Actor } from '../../../common/auth/actor.decorator';
import { AuthUser } from '../../../common/auth/actor.types';
import { AdminAuthService } from '../services/admin-auth.service';
import { AdminChangePasswordDto, AdminLoginDto } from '../dto/admin-auth.dto';

function meta(req: Request) {
  return { ip: req.ip, userAgent: req.headers['user-agent'] };
}

@ApiTags('admin-auth')
@Controller('admin')
export class AdminAuthController {
  constructor(private readonly auth: AdminAuthService) {}

  @Public()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('login')
  @ApiOperation({ summary: 'Admin / staff login (password + optional 2FA)' })
  login(@Body() dto: AdminLoginDto, @Req() req: Request) {
    return this.auth.login(dto, meta(req));
  }

  @Actor('admin')
  @ApiBearerAuth()
  @Get('profile')
  @ApiOperation({ summary: 'Current admin profile + permissions' })
  profile(@CurrentUser() user: AuthUser) {
    return this.auth.profile(user.id);
  }

  @Actor('admin')
  @ApiBearerAuth()
  @Put('change-password')
  @ApiOperation({ summary: 'Change own password (revokes sessions)' })
  changePassword(
    @CurrentUser() user: AuthUser,
    @Body() dto: AdminChangePasswordDto,
  ) {
    return this.auth.changePassword(user.id, dto);
  }

  @Actor('admin')
  @ApiBearerAuth()
  @Post('logout')
  @ApiOperation({ summary: 'Log out (revoke admin sessions)' })
  logout(@CurrentUser() user: AuthUser) {
    return this.auth.logout(user.id);
  }

  @Actor('admin')
  @ApiBearerAuth()
  @Post('2fa/setup')
  @ApiOperation({ summary: 'Start 2FA enrollment (returns secret + otpauth URI)' })
  setup2fa(@CurrentUser() user: AuthUser) {
    return this.auth.setupTwoFactor(user.id);
  }

  @Actor('admin')
  @ApiBearerAuth()
  @Post('2fa/enable')
  @ApiOperation({ summary: 'Confirm 2FA with a code from the authenticator' })
  enable2fa(@CurrentUser() user: AuthUser, @Body('otp') otp: string) {
    return this.auth.enableTwoFactor(user.id, otp);
  }

  @Actor('admin')
  @ApiBearerAuth()
  @Post('2fa/disable')
  @ApiOperation({ summary: 'Turn 2FA off (requires password)' })
  disable2fa(
    @CurrentUser() user: AuthUser,
    @Body() body: { password: string },
  ) {
    return this.auth.disableTwoFactor(user.id, body.password);
  }
}
