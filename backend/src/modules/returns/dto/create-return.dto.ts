import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsOptional, IsString, Min } from 'class-validator';

/**
 * Create a return request for a delivered order line. Sent as multipart (optional
 * images[]), so scalar fields arrive as strings and are coerced here.
 */
export class CreateReturnDto {
  @ApiProperty({ name: 'order_id' })
  @Type(() => Number)
  @IsInt()
  order_id!: number;

  @ApiPropertyOptional({ name: 'order_detail_id' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  order_detail_id?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  quantity?: number;

  @ApiProperty()
  @IsString()
  reason!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  note?: string;
}
