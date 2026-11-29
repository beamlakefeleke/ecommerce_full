import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, Min } from 'class-validator';

/** Body for POST /customer/loyalty-point/point-transfer -> { point }. */
export class PointTransferDto {
  @ApiProperty()
  @IsInt()
  @Min(1)
  @Type(() => Number)
  point!: number;
}
