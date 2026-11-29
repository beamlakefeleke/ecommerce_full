import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString } from 'class-validator';

/** Body for POST /api/v1/auth/guest/request. */
export class GuestLoginDto {
  @ApiPropertyOptional({ name: 'fcm_token' })
  @IsOptional()
  @IsString()
  fcm_token?: string;
}
