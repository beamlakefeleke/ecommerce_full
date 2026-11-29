import { ApiProperty } from '@nestjs/swagger';
import { IsOptional, IsString } from 'class-validator';

/**
 * POST /api/v1/customer/cm-firebase-token (sent as POST + _method:put by the client).
 * A value of '@' means "clear the stored token".
 */
export class FirebaseTokenDto {
  @ApiProperty({ name: 'cm_firebase_token' })
  @IsOptional()
  @IsString()
  cm_firebase_token?: string;
}
