import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsNotEmpty, IsOptional, IsString } from 'class-validator';

/** PUT /customer/order/cancel (client sends POST + _method:put). */
export class CancelOrderDto {
  @ApiProperty({ name: 'order_id' })
  @IsString()
  @IsNotEmpty()
  order_id!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  reason?: string;

  @ApiPropertyOptional({ name: 'guest_id' })
  @IsOptional()
  @IsString()
  guest_id?: string;
}

/** PUT /customer/order/payment-method (switch to COD). */
export class SwitchPaymentDto {
  @ApiProperty({ name: 'order_id' })
  @IsString()
  @IsNotEmpty()
  order_id!: string;

  @ApiPropertyOptional({ name: 'guest_id' })
  @IsOptional()
  @IsString()
  guest_id?: string;
}

/** POST /customer/order/refund-request (multipart; images under image[]). */
export class RefundRequestDto {
  @ApiProperty({ name: 'order_id' })
  @IsString()
  @IsNotEmpty()
  order_id!: string;

  @ApiPropertyOptional({ name: 'customer_reason' })
  @IsOptional()
  @IsString()
  customer_reason?: string;

  @ApiPropertyOptional({ name: 'customer_note' })
  @IsOptional()
  @IsString()
  customer_note?: string;

  @ApiPropertyOptional({ name: 'guest_id' })
  @IsOptional()
  @IsString()
  guest_id?: string;
}
