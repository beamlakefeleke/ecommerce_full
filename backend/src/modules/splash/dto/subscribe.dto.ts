import { ApiProperty } from '@nestjs/swagger';
import { IsEmail } from 'class-validator';

/** Body for POST /newsletter/subscribe -> { email }. */
export class SubscribeDto {
  @ApiProperty()
  @IsEmail()
  email!: string;
}
