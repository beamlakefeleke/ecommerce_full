import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString } from 'class-validator';

/** POST /api/v1/auth/refresh — professional addition (rotating refresh tokens). */
export class RefreshDto {
  @ApiProperty({ name: 'refresh_token' })
  @IsString()
  @IsNotEmpty()
  refresh_token!: string;
}
