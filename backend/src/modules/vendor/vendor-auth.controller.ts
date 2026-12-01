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
import {
  VendorAuthService,
  VendorUploads,
} from './services/vendor-auth.service';
import {
  VendorEmployeeLoginDto,
  VendorLoginDto,
  VendorRegisterDto,
} from './dto/vendor-auth.dto';

function meta(req: Request) {
  return { ip: req.ip, userAgent: req.headers['user-agent'] };
}

type MulterFiles = Record<string, Express.Multer.File[]>;

/**
 * Vendor auth endpoints. Registration matches the client's storeRegisterUri
 * (POST /auth/vendor/register, multipart with logo + cover_photo). Extra optional
 * document fields (business_license[], tin_certificate[], owner_id[], store_images[])
 * are accepted and stored privately.
 */
@ApiTags('vendor-auth')
@Controller()
export class VendorAuthController {
  constructor(private readonly auth: VendorAuthService) {}

  @Public()
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post('auth/vendor/register')
  @ApiConsumes('multipart/form-data')
  @ApiOperation({ summary: 'Register a store (pending admin approval)' })
  @UseInterceptors(
    FileFieldsInterceptor(
      [
        { name: 'logo', maxCount: 1 },
        { name: 'cover_photo', maxCount: 1 },
        { name: 'store_images[]', maxCount: 6 },
        { name: 'business_license[]', maxCount: 3 },
        { name: 'tin_certificate[]', maxCount: 3 },
        { name: 'owner_id[]', maxCount: 3 },
        { name: 'pharmacy_license[]', maxCount: 3 },
        { name: 'dealer_license[]', maxCount: 3 },
      ],
      { storage: memoryStorage(), limits: { fileSize: 10 * 1024 * 1024 } },
    ),
  )
  register(
    @Body() dto: VendorRegisterDto,
    @UploadedFiles() files: MulterFiles = {},
  ) {
    const uploads: VendorUploads = {
      logo: files['logo']?.[0],
      coverPhoto: files['cover_photo']?.[0],
      storeImages: files['store_images[]'] ?? [],
      documents: [
        { code: 'business_license', files: files['business_license[]'] ?? [] },
        { code: 'tin_certificate', files: files['tin_certificate[]'] ?? [] },
        { code: 'owner_national_id', files: files['owner_id[]'] ?? [] },
        { code: 'pharmacy_license', files: files['pharmacy_license[]'] ?? [] },
        { code: 'dealer_license', files: files['dealer_license[]'] ?? [] },
      ].filter((d) => d.files.length > 0),
    };
    return this.auth.register(dto, uploads);
  }

  @Public()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('auth/vendor/login')
  @ApiOperation({ summary: 'Vendor owner login' })
  login(@Body() dto: VendorLoginDto, @Req() req: Request) {
    return this.auth.login(dto, meta(req));
  }

  @Public()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('auth/vendor/employee/login')
  @ApiOperation({ summary: 'Vendor employee login' })
  employeeLogin(@Body() dto: VendorEmployeeLoginDto, @Req() req: Request) {
    return this.auth.employeeLogin(dto, meta(req));
  }

  @Actor('vendor')
  @ApiBearerAuth()
  @Get('vendor/approval-status')
  @ApiOperation({ summary: 'Vendor approval status + document checklist' })
  approvalStatus(@CurrentUser() user: AuthUser) {
    return this.auth.getApprovalStatus(user.vendorId ?? user.id);
  }
}
