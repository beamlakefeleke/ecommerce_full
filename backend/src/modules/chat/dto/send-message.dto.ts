import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString } from 'class-validator';

const PARTY_TYPES = ['admin', 'vendor', 'delivery_man'] as const;

/**
 * Multipart body for POST /customer/message/send. Mirrors the Flutter fields:
 * message, receiver_type, and EITHER conversation_id OR receiver_id. Files arrive as
 * the multipart field `image[]`. offset/limit are echoed by the client but the server
 * returns the first page.
 */
export class SendMessageDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  message?: string;

  @ApiProperty({ name: 'receiver_type', enum: PARTY_TYPES })
  @IsIn(PARTY_TYPES as unknown as string[])
  receiver_type!: (typeof PARTY_TYPES)[number];

  @ApiPropertyOptional({ name: 'conversation_id' })
  @IsOptional()
  @IsInt()
  @Type(() => Number)
  conversation_id?: number;

  @ApiPropertyOptional({ name: 'receiver_id' })
  @IsOptional()
  @IsInt()
  @Type(() => Number)
  receiver_id?: number;
}
