import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsEmail, IsOptional, IsString, MinLength } from 'class-validator';

/**
 * Multipart body for POST /customer/update-profile. Serves both profile update (f_name/
 * l_name/email + optional image) and password change (same + password). Wire keys mirror
 * the client exactly.
 */
export class UpdateProfileDto {
  @ApiPropertyOptional({ name: 'f_name' })
  @IsOptional()
  @IsString()
  f_name?: string;

  @ApiPropertyOptional({ name: 'l_name' })
  @IsOptional()
  @IsString()
  l_name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsEmail()
  email?: string;

  @ApiPropertyOptional({ description: 'Present only for a password change' })
  @IsOptional()
  @IsString()
  @MinLength(6)
  password?: string;
}
