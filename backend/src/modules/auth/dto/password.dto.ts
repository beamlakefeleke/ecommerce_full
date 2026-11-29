import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString, MinLength } from 'class-validator';

/** POST /api/v1/auth/forgot-password */
export class ForgotPasswordDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  phone!: string;
}

/** POST /api/v1/auth/verify-token  (verify a password-reset token) */
export class VerifyTokenDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  phone!: string;

  @ApiProperty({ name: 'reset_token' })
  @IsString()
  @IsNotEmpty()
  reset_token!: string;
}

/** POST /api/v1/auth/reset-password  (sent as POST + _method:put by the client) */
export class ResetPasswordDto {
  @ApiProperty({ name: 'reset_token' })
  @IsString()
  @IsNotEmpty()
  reset_token!: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  phone!: string;

  @ApiProperty()
  @IsString()
  @MinLength(6)
  password!: string;

  @ApiProperty({ name: 'confirm_password' })
  @IsString()
  @MinLength(6)
  confirm_password!: string;
}

/** POST /api/v1/auth/verify-phone */
export class VerifyPhoneDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  phone!: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  otp!: string;
}
