import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsEmail,
  IsNotEmpty,
  IsOptional,
  IsString,
  MinLength,
} from 'class-validator';

/**
 * Body for POST /api/v1/auth/sign-up.
 * Wire keys mirror the Flutter SignUpBodyModel exactly (snake_case).
 */
export class SignUpDto {
  @ApiProperty({ name: 'f_name' })
  @IsString()
  @IsNotEmpty()
  f_name!: string;

  @ApiPropertyOptional({ name: 'l_name' })
  @IsOptional()
  @IsString()
  l_name?: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  phone!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsEmail()
  email?: string;

  @ApiProperty()
  @IsString()
  @MinLength(6)
  password!: string;

  @ApiPropertyOptional({ name: 'ref_code' })
  @IsOptional()
  @IsString()
  ref_code?: string;
}
