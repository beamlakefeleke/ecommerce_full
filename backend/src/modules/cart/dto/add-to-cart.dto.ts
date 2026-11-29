import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsArray,
  IsInt,
  IsOptional,
  IsString,
  ValidateNested,
} from 'class-validator';

/** One variation entry in the add/update body: { name, values: { label: [...] } }. */
export class CartVariationDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  name?: string;

  @ApiPropertyOptional({ type: Object })
  @IsOptional()
  values?: { label?: string[] } | Record<string, unknown>;
}

/**
 * Add/update body. Wire keys mirror the Flutter OnlineCart.toJson() exactly.
 * `guest_id` arrives as a query param (not in the body) for anonymous carts.
 */
export class AddToCartDto {
  @ApiPropertyOptional({ name: 'cart_id' })
  @IsOptional()
  @IsInt()
  @Type(() => Number)
  cart_id?: number;

  @ApiPropertyOptional({ name: 'item_id' })
  @IsOptional()
  @IsInt()
  @Type(() => Number)
  item_id?: number;

  @ApiPropertyOptional({ name: 'item_campaign_id' })
  @IsOptional()
  @IsInt()
  @Type(() => Number)
  item_campaign_id?: number;

  @ApiProperty()
  @IsString()
  price!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  variant?: string;

  @ApiPropertyOptional({ type: [CartVariationDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CartVariationDto)
  variation?: CartVariationDto[];

  @ApiProperty()
  @IsInt()
  @Type(() => Number)
  quantity!: number;

  @ApiPropertyOptional({ name: 'add_on_ids', type: [Number] })
  @IsOptional()
  @IsArray()
  @Type(() => Number)
  add_on_ids?: number[];

  @ApiPropertyOptional({ name: 'add_on_qtys', type: [Number] })
  @IsOptional()
  @IsArray()
  @Type(() => Number)
  add_on_qtys?: number[];

  @ApiPropertyOptional({ name: 'add_ons', type: [Object] })
  @IsOptional()
  @IsArray()
  add_ons?: Record<string, unknown>[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  model?: string;

  @ApiPropertyOptional({ name: 'item_type' })
  @IsOptional()
  @IsString()
  item_type?: string;
}
