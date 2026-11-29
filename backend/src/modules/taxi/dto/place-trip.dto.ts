import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString } from 'class-validator';

/**
 * Body for POST /trip/place. The client posts a string-keyed map; the fields below are
 * the known ones (others pass through). Wire keys mirror the client.
 */
export class PlaceTripDto {
  @ApiProperty({ name: 'vehicle_id' })
  @IsString()
  vehicle_id!: string;

  @ApiPropertyOptional({ name: 'payment_method' })
  @IsOptional() @IsString() payment_method?: string;

  @ApiPropertyOptional() @IsOptional() @IsString() distance?: string;
  @ApiPropertyOptional({ name: 'estimated_fare' })
  @IsOptional() @IsString() estimated_fare?: string;
  @ApiPropertyOptional({ name: 'fare_category' })
  @IsOptional() @IsString() fare_category?: string;
  @ApiPropertyOptional({ name: 'start_latitude' })
  @IsOptional() @IsString() start_latitude?: string;
  @ApiPropertyOptional({ name: 'start_longitude' })
  @IsOptional() @IsString() start_longitude?: string;
  @ApiPropertyOptional({ name: 'end_latitude' })
  @IsOptional() @IsString() end_latitude?: string;
  @ApiPropertyOptional({ name: 'end_longitude' })
  @IsOptional() @IsString() end_longitude?: string;
  @ApiPropertyOptional({ name: 'pickup_address' })
  @IsOptional() @IsString() pickup_address?: string;
  @ApiPropertyOptional({ name: 'destination_address' })
  @IsOptional() @IsString() destination_address?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() coupon_code?: string;
}
