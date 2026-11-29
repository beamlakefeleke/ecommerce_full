import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString } from 'class-validator';

/**
 * Place-order body. The client sends everything as multipart STRING fields (see
 * PlaceOrderBodyModel.toJson -> Map<String,String>), so every field is a string here and
 * the service parses/validates. `cart` and `receiver_details` are JSON-encoded strings.
 * Wire keys mirror the client exactly.
 */
export class PlaceOrderDto {
  @ApiProperty({ description: 'JSON-encoded array of cart lines' })
  @IsString()
  cart!: string;

  @ApiPropertyOptional({ name: 'coupon_discount_amount' })
  @IsOptional() @IsString() coupon_discount_amount?: string;

  @ApiProperty({ name: 'order_amount' })
  @IsString() order_amount!: string;

  @ApiProperty({ name: 'order_type' })
  @IsString() order_type!: string;

  @ApiProperty({ name: 'payment_method' })
  @IsString() payment_method!: string;

  @ApiPropertyOptional({ name: 'order_note' })
  @IsOptional() @IsString() order_note?: string;

  @ApiPropertyOptional({ name: 'coupon_code' })
  @IsOptional() @IsString() coupon_code?: string;

  @ApiPropertyOptional({ name: 'store_id' })
  @IsOptional() @IsString() store_id?: string;

  @ApiProperty() @IsString() distance!: string;

  @ApiPropertyOptional({ name: 'schedule_at' })
  @IsOptional() @IsString() schedule_at?: string;

  @ApiProperty({ name: 'discount_amount' })
  @IsString() discount_amount!: string;

  @ApiProperty({ name: 'tax_amount' })
  @IsString() tax_amount!: string;

  @ApiPropertyOptional() @IsOptional() @IsString() address?: string;

  @ApiPropertyOptional({ name: 'receiver_details', description: 'JSON-encoded address' })
  @IsOptional() @IsString() receiver_details?: string;

  @ApiPropertyOptional() @IsOptional() @IsString() latitude?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() longitude?: string;

  @ApiPropertyOptional({ name: 'sender_zone_id' })
  @IsOptional() @IsString() sender_zone_id?: string;

  @ApiPropertyOptional({ name: 'contact_person_name' })
  @IsOptional() @IsString() contact_person_name?: string;

  @ApiPropertyOptional({ name: 'contact_person_number' })
  @IsOptional() @IsString() contact_person_number?: string;

  @ApiPropertyOptional({ name: 'contact_person_email' })
  @IsOptional() @IsString() contact_person_email?: string;

  @ApiPropertyOptional({ name: 'address_type' })
  @IsOptional() @IsString() address_type?: string;

  @ApiPropertyOptional({ name: 'parcel_category_id' })
  @IsOptional() @IsString() parcel_category_id?: string;

  @ApiPropertyOptional({ name: 'charge_payer' })
  @IsOptional() @IsString() charge_payer?: string;

  @ApiPropertyOptional() @IsOptional() @IsString() road?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() house?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() floor?: string;

  @ApiPropertyOptional({ name: 'dm_tips' })
  @IsOptional() @IsString() dm_tips?: string;

  @ApiPropertyOptional({ name: 'unavailable_item_note' })
  @IsOptional() @IsString() unavailable_item_note?: string;

  @ApiPropertyOptional({ name: 'delivery_instruction' })
  @IsOptional() @IsString() delivery_instruction?: string;

  @ApiPropertyOptional() @IsOptional() @IsString() cutlery?: string;

  @ApiPropertyOptional({ name: 'partial_payment' })
  @IsOptional() @IsString() partial_payment?: string;

  @ApiPropertyOptional({ name: 'guest_id' })
  @IsOptional() @IsString() guest_id?: string;

  @ApiPropertyOptional({ name: 'is_buy_now' })
  @IsOptional() @IsString() is_buy_now?: string;
}
