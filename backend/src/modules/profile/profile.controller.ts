import {
  Body,
  Controller,
  Delete,
  Get,
  Post,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiBearerAuth,
  ApiConsumes,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { diskStorage } from 'multer';
import { extname } from 'path';
import { randomUUID } from 'crypto';
import { CurrentUser } from '../../common/auth/auth.decorators';
import { AuthUser } from '../../common/auth/jwt.strategy';
import { ProfileService } from './profile.service';
import { UpdateProfileDto } from './dto/update-profile.dto';

const profileStorage = diskStorage({
  destination: './uploads/profile',
  filename: (_req, file, cb) =>
    cb(null, `${randomUUID()}${extname(file.originalname)}`),
});

/**
 * Profile routes mirror the Flutter profile data source (under /api/v1, bearer auth):
 *   GET    /customer/info
 *   POST   /customer/update-profile  (multipart; image under `image`)
 *   DELETE /customer/remove-account
 */
@ApiTags('profile')
@ApiBearerAuth()
@Controller('customer')
export class ProfileController {
  constructor(private readonly profile: ProfileService) {}

  @Get('info')
  @ApiOperation({ summary: 'Get the current customer profile' })
  info(@CurrentUser() user: AuthUser) {
    return this.profile.getUserInfo(user.id);
  }

  @Post('update-profile')
  @ApiConsumes('multipart/form-data')
  @ApiOperation({ summary: 'Update profile (or change password if password is sent)' })
  @UseInterceptors(
    FileInterceptor('image', {
      storage: profileStorage,
      limits: { fileSize: 5 * 1024 * 1024 },
    }),
  )
  update(
    @CurrentUser() user: AuthUser,
    @Body() dto: UpdateProfileDto,
    @UploadedFile() image?: Express.Multer.File,
  ) {
    const path = image ? `/uploads/profile/${image.filename}` : null;
    return this.profile.updateProfile(user.id, dto, path);
  }

  @Delete('remove-account')
  @ApiOperation({ summary: 'Delete the customer account' })
  remove(@CurrentUser() user: AuthUser) {
    return this.profile.deleteAccount(user.id);
  }
}
