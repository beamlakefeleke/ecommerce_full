import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Post,
  Put,
  UploadedFiles,
  UseInterceptors,
} from '@nestjs/common';
import { FilesInterceptor } from '@nestjs/platform-express';
import {
  ApiBearerAuth,
  ApiConsumes,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { memoryStorage } from 'multer';
import { CurrentUser } from '../../common/auth/auth.decorators';
import { AuthUser } from '../../common/auth/actor.types';
import { StorageService } from '../../core/storage/storage.service';
import { CreateReturnDto } from './dto/create-return.dto';
import { ReturnsService } from './returns.service';

/**
 * Customer product returns (default actor = customer).
 *   GET  /customer/returns
 *   POST /customer/returns            (multipart; images[])
 *   PUT  /customer/returns/:id/cancel
 */
@ApiTags('returns')
@ApiBearerAuth()
@Controller('customer/returns')
export class ReturnsController {
  constructor(
    private readonly returns: ReturnsService,
    private readonly storage: StorageService,
  ) {}

  @Get()
  @ApiOperation({ summary: 'List the customer’s return requests' })
  list(@CurrentUser() user: AuthUser) {
    return this.returns.list(user.id);
  }

  @Post()
  @ApiConsumes('multipart/form-data')
  @ApiOperation({ summary: 'Request a product return (images under images[])' })
  @UseInterceptors(
    FilesInterceptor('images[]', 6, {
      storage: memoryStorage(),
      limits: { fileSize: 5 * 1024 * 1024 },
    }),
  )
  async create(
    @CurrentUser() user: AuthUser,
    @Body() dto: CreateReturnDto,
    @UploadedFiles() files: Express.Multer.File[] = [],
  ) {
    const stored = await Promise.all(
      (files ?? []).map((f) =>
        this.storage.save({
          buffer: f.buffer,
          originalName: f.originalname,
          mimeType: f.mimetype,
          folder: `returns/${user.id}`,
          visibility: 'public',
        }),
      ),
    );
    return this.returns.create(
      user.id,
      dto,
      stored.map((s) => s.url ?? s.key),
    );
  }

  @Put(':id/cancel')
  @ApiOperation({ summary: 'Cancel a pending return request' })
  cancel(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.returns.cancel(user.id, id);
  }
}
