import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEmail, IsNotEmpty, IsOptional, IsString } from 'class-validator';

export class AdminLoginDto {
  @ApiProperty() @IsEmail() email!: string;
  @ApiProperty() @IsString() @IsNotEmpty() password!: string;

  @ApiPropertyOptional({ description: '6-digit TOTP code when 2FA is enabled' })
  @IsOptional() @IsString() otp?: string;
}

export class AdminChangePasswordDto {
  @ApiProperty({ name: 'current_password' })
  @IsString() @IsNotEmpty() current_password!: string;

  @ApiProperty({ name: 'new_password' })
  @IsString() @IsNotEmpty() new_password!: string;
}
