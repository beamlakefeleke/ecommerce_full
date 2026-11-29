import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsNumber, IsOptional, IsString, Min } from 'class-validator';

/** Body for POST /customer/wallet/add-fund. Wire keys mirror the client exactly. */
export class AddFundDto {
  @ApiProperty()
  @IsNumber()
  @Min(1)
  @Type(() => Number)
  amount!: number;

  @ApiProperty({ name: 'payment_method' })
  @IsString()
  payment_method!: string;

  @ApiPropertyOptional({ name: 'payment_platform' })
  @IsOptional()
  @IsString()
  payment_platform?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  callback?: string;
}
