import {
  BadRequestException,
  Controller,
  Get,
  Query,
  Res,
} from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import { Response } from 'express';
import { Public } from '../../common/auth/auth.decorators';
import { StorageService } from './storage.service';

/**
 * Streams a PRIVATE file (KYC document) after verifying the HMAC signature the
 * StorageService put in the link. The route is @Public() because authorisation is the
 * signature itself: only code that can sign (i.e. a staff action that generated the
 * link) can produce a valid URL, and the link expires. This keeps documents off the
 * static `/uploads` path while still letting an authorised admin open them.
 */
@ApiExcludeController()
@Controller('files')
export class StorageController {
  constructor(private readonly storage: StorageService) {}

  @Public()
  @Get('private')
  async getPrivate(
    @Query('key') key: string,
    @Query('expires') expires: string,
    @Query('sig') sig: string,
    @Res() res: Response,
  ): Promise<void> {
    if (!key || !expires || !sig) {
      throw new BadRequestException('Missing signed-link parameters');
    }
    const ok = this.storage.verifyPrivateSignature(key, Number(expires), sig);
    if (!ok) {
      res.status(403).json({
        message: 'Link expired or invalid',
        errors: [{ code: 'forbidden', message: 'Link expired or invalid' }],
      });
      return;
    }

    try {
      const file = await this.storage.openPrivate(key);
      res.setHeader('Content-Type', file.mimeType);
      res.setHeader('Content-Length', file.sizeBytes);
      res.setHeader('Cache-Control', 'private, no-store');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      file.stream.pipe(res);
    } catch {
      res.status(404).json({
        message: 'File not found',
        errors: [{ code: 'not_found', message: 'File not found' }],
      });
    }
  }
}
