import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsArray,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
} from 'class-validator';

/**
 * Create/update body for an address. Wire keys mirror the Flutter AddressModel.toJson()
 * exactly (snake_case; `road` is the street number, `contact_person_email` is email).
 * `_method` is stripped by MethodOverrideMiddleware before this DTO binds.
 */
export class UpsertAddressDto {
  @ApiPropertyOptional({ name: 'address_type' })
  @IsOptional()
  @IsString()
  address_type?: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  address!: string;

  @ApiPropertyOptional({ name: 'additional_address' })
  @IsOptional()
  @IsString()
  additional_address?: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  latitude!: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  longitude!: string;

  @ApiPropertyOptional({ name: 'contact_person_name' })
  @IsOptional()
  @IsString()
  contact_person_name?: string;

  @ApiPropertyOptional({ name: 'contact_person_number' })
  @IsOptional()
  @IsString()
  contact_person_number?: string;

  @ApiPropertyOptional({ name: 'contact_person_email' })
  @IsOptional()
  @IsString()
  contact_person_email?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  road?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  house?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  floor?: string;

  @ApiPropertyOptional({ name: 'zone_id' })
  @IsOptional()
  @IsInt()
  @Type(() => Number)
  zone_id?: number;

  @ApiPropertyOptional({ name: 'zone_ids', type: [Number] })
  @IsOptional()
  @IsArray()
  @IsInt({ each: true })
  @Type(() => Number)
  zone_ids?: number[];

  @ApiPropertyOptional({ name: 'area_ids', type: [Number] })
  @IsOptional()
  @IsArray()
  @IsInt({ each: true })
  @Type(() => Number)
  area_ids?: number[];
}
