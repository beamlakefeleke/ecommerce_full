import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEmail, IsNotEmpty, IsOptional, IsString } from 'class-validator';

/**
 * Vendor registration body. Matches the Flutter StoreBodyModel.toJson() wire exactly
 * (sent as multipart with logo + cover_photo files):
 *   translations, tax, minimum_delivery_time, maximum_delivery_time,
 *   latitude, longitude, f_name, l_name, phone, email, password,
 *   zone_id, module_id, delivery_time_type.
 * Extra optional document files are accepted too (business_license, etc.).
 */
export class VendorRegisterDto {
  @ApiPropertyOptional({ description: 'JSON-encoded [{locale,key,value}] name/address' })
  @IsOptional() @IsString() translations?: string;

  @ApiPropertyOptional() @IsOptional() @IsString() tax?: string;

  @ApiPropertyOptional({ name: 'minimum_delivery_time' })
  @IsOptional() @IsString() minimum_delivery_time?: string;

  @ApiPropertyOptional({ name: 'maximum_delivery_time' })
  @IsOptional() @IsString() maximum_delivery_time?: string;

  @ApiPropertyOptional({ name: 'delivery_time_type' })
  @IsOptional() @IsString() delivery_time_type?: string;

  @ApiProperty() @IsString() @IsNotEmpty() latitude!: string;
  @ApiProperty() @IsString() @IsNotEmpty() longitude!: string;

  @ApiProperty({ name: 'f_name' })
  @IsString() @IsNotEmpty() f_name!: string;

  @ApiPropertyOptional({ name: 'l_name' })
  @IsOptional() @IsString() l_name?: string;

  @ApiProperty() @IsString() @IsNotEmpty() phone!: string;
  @ApiProperty() @IsEmail() email!: string;
  @ApiProperty() @IsString() @IsNotEmpty() password!: string;

  @ApiProperty({ name: 'zone_id' })
  @IsString() @IsNotEmpty() zone_id!: string;

  @ApiProperty({ name: 'module_id' })
  @IsString() @IsNotEmpty() module_id!: string;

  /** Optional store display name when translations are not supplied. */
  @ApiPropertyOptional() @IsOptional() @IsString() name?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() address?: string;
}

export class VendorLoginDto {
  @ApiProperty() @IsEmail() email!: string;
  @ApiProperty() @IsString() @IsNotEmpty() password!: string;

  @ApiPropertyOptional({ name: 'fcm_token' })
  @IsOptional() @IsString() fcm_token?: string;
}

export class VendorEmployeeLoginDto {
  @ApiProperty() @IsString() @IsNotEmpty() phone!: string;
  @ApiProperty() @IsString() @IsNotEmpty() password!: string;

  @ApiPropertyOptional({ name: 'fcm_token' })
  @IsOptional() @IsString() fcm_token?: string;
}
