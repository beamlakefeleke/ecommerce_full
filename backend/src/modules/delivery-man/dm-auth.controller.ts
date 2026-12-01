import {
  Body,
  Controller,
  Get,
  Post,
  Req,
  UploadedFiles,
  UseInterceptors,
} from '@nestjs/common';
import { FileFieldsInterceptor } from '@nestjs/platform-express';
import {
  ApiBearerAuth,
  ApiConsumes,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { memoryStorage } from 'multer';
import { Request } from 'express';
import { CurrentUser, Public } from '../../common/auth/auth.decorators';
import { Actor } from '../../common/auth/actor.decorator';
import { AuthUser } from '../../common/auth/actor.types';
import { DmAuthService, DmUploads } from './services/dm-auth.service';
import { DmLoginDto, DmRegisterDto } from './dto/dm-auth.dto';

function meta(req: Request) {
  return { ip: req.ip, userAgent: req.headers['user-agent'] };
}

type MulterFiles = Record<string, Express.Multer.File[]>;

/**
 * Driver auth. Registration matches the client's dmRegisterUri
 * (POST /auth/delivery-man/store, multipart with image + identity_image[]). Extra
 * document fields (driving_license[], vehicle_registration[], vehicle_insurance[]) are
 * accepted and stored privately.
 */
@ApiTags('delivery-man-auth')
@Controller()
export class DmAuthController {
  constructor(private readonly auth: DmAuthService) {}

  @Public()
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post('auth/delivery-man/store')
  @ApiConsumes('multipart/form-data')
  @ApiOperation({ summary: 'Register a driver (pending admin approval)' })
  @UseInterceptors(
    FileFieldsInterceptor(
      [
        { name: 'image', maxCount: 1 },
        { name: 'identity_image[]', maxCount: 4 },
        { name: 'driving_license[]', maxCount: 3 },
        { name: 'vehicle_registration[]', maxCount: 3 },
        { name: 'vehicle_insurance[]', maxCount: 3 },
      ],
      { storage: memoryStorage(), limits: { fileSize: 10 * 1024 * 1024 } },
    ),
  )
  register(
    @Body() dto: DmRegisterDto,
    @UploadedFiles() files: MulterFiles = {},
  ) {
    const uploads: DmUploads = {
      image: files['image']?.[0],
      identityImages: files['identity_image[]'] ?? [],
      documents: [
        { code: 'driving_license', files: files['driving_license[]'] ?? [] },
        {
          code: 'vehicle_registration',
          files: files['vehicle_registration[]'] ?? [],
        },
        { code: 'vehicle_insurance', files: files['vehicle_insurance[]'] ?? [] },
      ].filter((d) => d.files.length > 0),
    };
    return this.auth.register(dto, uploads);
  }

  @Public()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('auth/delivery-man/login')
  @ApiOperation({ summary: 'Driver login' })
  login(@Body() dto: DmLoginDto, @Req() req: Request) {
    return this.auth.login(dto, meta(req));
  }

  @Actor('delivery_man')
  @ApiBearerAuth()
  @Get('delivery-man/approval-status')
  @ApiOperation({ summary: 'Driver approval status + document checklist' })
  approvalStatus(@CurrentUser() user: AuthUser) {
    return this.auth.getApprovalStatus(user.id);
  }
}
