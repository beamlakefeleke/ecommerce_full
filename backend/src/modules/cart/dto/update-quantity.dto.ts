import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsNumber } from 'class-validator';

/** Body for PUT /customer/cart/update/:cartId -> { price, quantity }. */
export class UpdateQuantityDto {
  @ApiProperty()
  @IsNumber()
  @Type(() => Number)
  price!: number;

  @ApiProperty()
  @IsInt()
  @Type(() => Number)
  quantity!: number;
}
