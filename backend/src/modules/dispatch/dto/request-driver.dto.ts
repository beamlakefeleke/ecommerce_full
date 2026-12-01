import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString } from 'class-validator';

export class RequestDriverDto {
  @ApiProperty({ name: 'order_id' })
  @IsString()
  @IsNotEmpty()
  order_id!: string;
}
