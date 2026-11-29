import { ApiProperty } from '@nestjs/swagger';
import { IsEmail, IsNotEmpty, IsString } from 'class-validator';

/** POST /api/v1/auth/check-email (professional addition; app has the URI reserved) */
export class CheckEmailDto {
  @ApiProperty()
  @IsEmail()
  email!: string;
}

/** POST /api/v1/auth/verify-email */
export class VerifyEmailDto {
  @ApiProperty()
  @IsEmail()
  email!: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  otp!: string;
}
