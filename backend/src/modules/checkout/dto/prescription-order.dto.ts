import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString } from 'class-validator';

/** Multipart body for POST /customer/order/prescription/place (files: order_attachment[]). */
export class PrescriptionOrderDto {
  @ApiProperty({ name: 'store_id' })
  @IsString() store_id!: string;

  @ApiProperty() @IsString() distance!: string;
  @ApiProperty() @IsString() address!: string;
  @ApiProperty() @IsString() longitude!: string;
  @ApiProperty() @IsString() latitude!: string;

  @ApiPropertyOptional({ name: 'order_note' })
  @IsOptional() @IsString() order_note?: string;

  @ApiPropertyOptional({ name: 'dm_tips' })
  @IsOptional() @IsString() dm_tips?: string;

  @ApiPropertyOptional({ name: 'delivery_instruction' })
  @IsOptional() @IsString() delivery_instruction?: string;
}
