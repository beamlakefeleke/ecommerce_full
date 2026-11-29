import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString } from 'class-validator';

/**
 * Body for POST /api/v1/auth/social-login and /auth/social-register.
 * Mirrors the Flutter SocialLogInBody (snake_case unique_id).
 */
export class SocialLoginDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  email?: string;

  @ApiProperty({ description: 'Provider id token / access token' })
  @IsString()
  token!: string;

  @ApiPropertyOptional({ name: 'unique_id' })
  @IsOptional()
  @IsString()
  unique_id?: string;

  @ApiProperty({ enum: ['google', 'facebook', 'apple'] })
  @IsIn(['google', 'facebook', 'apple'])
  medium!: 'google' | 'facebook' | 'apple';

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  phone?: string;
}
