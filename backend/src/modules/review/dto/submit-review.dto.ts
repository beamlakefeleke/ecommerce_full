import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsOptional, IsString, Max, Min } from 'class-validator';

/** Body for POST /items/reviews/submit. Wire keys mirror the Flutter ReviewBodyModel. */
export class SubmitReviewDto {
  @ApiProperty({ name: 'item_id' })
  @IsInt()
  @Type(() => Number)
  item_id!: number;

  @ApiPropertyOptional({ name: 'order_id' })
  @IsOptional()
  @IsInt()
  @Type(() => Number)
  order_id?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  comment?: string;

  @ApiProperty()
  @IsInt()
  @Min(1)
  @Max(5)
  @Type(() => Number)
  rating!: number;
}

/** Body for POST /delivery-man/reviews/submit. */
export class SubmitDeliveryManReviewDto {
  @ApiProperty({ name: 'delivery_man_id' })
  @IsInt()
  @Type(() => Number)
  delivery_man_id!: number;

  @ApiPropertyOptional({ name: 'order_id' })
  @IsOptional()
  @IsInt()
  @Type(() => Number)
  order_id?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  comment?: string;

  @ApiProperty()
  @IsInt()
  @Min(1)
  @Max(5)
  @Type(() => Number)
  rating!: number;
}
