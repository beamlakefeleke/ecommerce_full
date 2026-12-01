import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Min,
} from 'class-validator';

/** A variant (SKU) in create/update payloads. */
export class ItemVariantDto {
  @ApiPropertyOptional() @IsOptional() @IsInt() id?: number;
  @ApiPropertyOptional() @IsOptional() @IsString() sku?: string;
  @ApiProperty({ description: 'Attribute values, e.g. {"size":"m","color":"red"}' })
  attributes!: Record<string, string>;
  @ApiProperty() @IsNumber() @Min(0) price!: number;
  @ApiProperty() @IsInt() @Min(0) stock!: number;
  @ApiPropertyOptional({ type: [String] })
  @IsOptional() @IsArray() images?: string[];
}

export class CreateVendorItemDto {
  @ApiProperty() @IsString() name!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() description?: string;

  @ApiProperty({ name: 'category_id' })
  @Type(() => Number) @IsInt() category_id!: number;

  @ApiPropertyOptional({ name: 'sub_category_id' })
  @IsOptional() @Type(() => Number) @IsInt() sub_category_id?: number;

  @ApiPropertyOptional({ name: 'brand_id' })
  @IsOptional() @Type(() => Number) @IsInt() brand_id?: number;

  @ApiProperty() @Type(() => Number) @IsNumber() @Min(0) price!: number;

  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsNumber() tax?: number;
  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsNumber() discount?: number;

  @ApiPropertyOptional({ name: 'discount_type' })
  @IsOptional() @IsString() discount_type?: string;

  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsInt() stock?: number;

  @ApiPropertyOptional({ description: 'Attribute values keyed by attribute code' })
  @IsOptional() attributes?: Record<string, string>;

  @ApiPropertyOptional({ type: [ItemVariantDto] })
  @IsOptional() @IsArray() variants?: ItemVariantDto[];

  @ApiPropertyOptional() @IsOptional() @IsString() condition?: string;
  @ApiPropertyOptional({ name: 'warranty_months' })
  @IsOptional() @Type(() => Number) @IsInt() warranty_months?: number;

  @ApiPropertyOptional({ name: 'weight_kg' })
  @IsOptional() @Type(() => Number) @IsNumber() weight_kg?: number;

  @ApiPropertyOptional({ name: 'is_draft' })
  @IsOptional() @IsBoolean() is_draft?: boolean;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional() @IsArray() images?: string[];
}

export class UpdateVendorItemDto extends CreateVendorItemDto {}

export class UpdateStockDto {
  @ApiProperty() @Type(() => Number) @IsInt() @Min(0) stock!: number;

  @ApiPropertyOptional({ name: 'variant_id' })
  @IsOptional() @Type(() => Number) @IsInt() variant_id?: number;
}

export class ItemStatusDto {
  @ApiProperty() @IsBoolean() status!: boolean;
}
