import {
  Body,
  Controller,
  Get,
  ParseIntPipe,
  Post,
  Query,
  UploadedFiles,
  UseInterceptors,
} from '@nestjs/common';
import { FilesInterceptor } from '@nestjs/platform-express';
import {
  ApiBearerAuth,
  ApiConsumes,
  ApiOperation,
  ApiQuery,
  ApiTags,
} from '@nestjs/swagger';
import { diskStorage } from 'multer';
import { extname } from 'path';
import { randomUUID } from 'crypto';
import { CurrentUser, Public } from '../../common/auth/auth.decorators';
import { AuthUser } from '../../common/auth/jwt.strategy';
import { ReviewService } from './review.service';
import {
  SubmitDeliveryManReviewDto,
  SubmitReviewDto,
} from './dto/submit-review.dto';

const reviewStorage = diskStorage({
  destination: './uploads/reviews',
  filename: (_req, file, cb) =>
    cb(null, `${randomUUID()}${extname(file.originalname)}`),
});

/**
 * Review routes mirror the Flutter review data source (under /api/v1):
 *   GET  /stores/reviews?store_id=       (public)
 *   POST /items/reviews/submit           (bearer; attachments under attachment[])
 *   POST /delivery-man/reviews/submit    (bearer)
 */
@ApiTags('review')
@Controller()
export class ReviewController {
  constructor(private readonly reviews: ReviewService) {}

  @Public()
  @Get('stores/reviews')
  @ApiOperation({ summary: 'List reviews for a store' })
  @ApiQuery({ name: 'store_id' })
  storeReviews(@Query('store_id', ParseIntPipe) storeId: number) {
    return this.reviews.getStoreReviews(storeId);
  }

  @ApiBearerAuth()
  @Post('items/reviews/submit')
  @ApiConsumes('multipart/form-data')
  @ApiOperation({ summary: 'Submit an item review' })
  @UseInterceptors(
    FilesInterceptor('attachment[]', 6, {
      storage: reviewStorage,
      limits: { fileSize: 5 * 1024 * 1024 },
    }),
  )
  submitReview(
    @CurrentUser() user: AuthUser,
    @Body() dto: SubmitReviewDto,
    @UploadedFiles() files: Express.Multer.File[] = [],
  ) {
    const attachment = (files ?? []).map((f) => `/uploads/reviews/${f.filename}`);
    return this.reviews.submitReview(user.id, dto, attachment);
  }

  @ApiBearerAuth()
  @Post('delivery-man/reviews/submit')
  @ApiConsumes('multipart/form-data')
  @ApiOperation({ summary: 'Submit a delivery-man review' })
  @UseInterceptors(
    FilesInterceptor('attachment[]', 6, {
      storage: reviewStorage,
      limits: { fileSize: 5 * 1024 * 1024 },
    }),
  )
  submitDmReview(
    @CurrentUser() user: AuthUser,
    @Body() dto: SubmitDeliveryManReviewDto,
    @UploadedFiles() files: Express.Multer.File[] = [],
  ) {
    const attachment = (files ?? []).map((f) => `/uploads/reviews/${f.filename}`);
    return this.reviews.submitDeliveryManReview(user.id, dto, attachment);
  }
}
