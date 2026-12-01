import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEmail, IsNotEmpty, IsOptional, IsString } from 'class-validator';

/**
 * Driver registration body. Matches the Flutter DeliveryManBody.toJson() wire exactly
 * (sent as multipart with `image` + `identity_image[]` files):
 *   f_name, l_name, phone, email, password, identity_type, identity_number,
 *   earning, zone_id, vehicle_id.
 */
export class DmRegisterDto {
  @ApiProperty({ name: 'f_name' })
  @IsString() @IsNotEmpty() f_name!: string;

  @ApiPropertyOptional({ name: 'l_name' })
  @IsOptional() @IsString() l_name?: string;

  @ApiProperty() @IsString() @IsNotEmpty() phone!: string;

  @ApiPropertyOptional() @IsOptional() @IsEmail() email?: string;

  @ApiProperty() @IsString() @IsNotEmpty() password!: string;

  @ApiPropertyOptional({ name: 'identity_type' })
  @IsOptional() @IsString() identity_type?: string;

  @ApiPropertyOptional({ name: 'identity_number' })
  @IsOptional() @IsString() identity_number?: string;

  /** 'freelance' | 'salary' (client sends a string). */
  @ApiPropertyOptional() @IsOptional() @IsString() earning?: string;

  @ApiProperty({ name: 'zone_id' })
  @IsString() @IsNotEmpty() zone_id!: string;

  @ApiProperty({ name: 'vehicle_id' })
  @IsString() @IsNotEmpty() vehicle_id!: string;
}

export class DmLoginDto {
  @ApiProperty() @IsString() @IsNotEmpty() phone!: string;
  @ApiProperty() @IsString() @IsNotEmpty() password!: string;

  @ApiPropertyOptional({ name: 'fcm_token' })
  @IsOptional() @IsString() fcm_token?: string;
}
