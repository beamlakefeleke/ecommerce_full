import {
  Controller,
  DefaultValuePipe,
  Get,
  ParseIntPipe,
  Query,
} from '@nestjs/common';
import { ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { Public } from '../../common/auth/auth.decorators';
import { ParcelService } from './parcel.service';

/**
 * Parcel routes mirror the parcel-specific endpoints of the Flutter parcel data source
 * (under /api/v1, public). Offline-methods/distance/place-order/place-details are served
 * by the checkout and location modules.
 *   GET /parcel-category
 *   GET /customer/order/parcel-instructions
 *   GET /other-banners/why-choose
 *   GET /other-banners/video-content
 */
@ApiTags('parcel')
@Controller()
export class ParcelController {
  constructor(private readonly parcel: ParcelService) {}

  @Public()
  @Get('parcel-category')
  @ApiOperation({ summary: 'List parcel categories' })
  categories() {
    return this.parcel.getCategories();
  }

  @Public()
  @Get('customer/order/parcel-instructions')
  @ApiOperation({ summary: 'Parcel handling instructions (paginated)' })
  @ApiQuery({ name: 'offset', required: false })
  instructions(
    @Query('offset', new DefaultValuePipe(1), ParseIntPipe) offset: number,
  ) {
    return this.parcel.getInstructions(offset);
  }

  @Public()
  @Get('other-banners/why-choose')
  @ApiOperation({ summary: 'Why-choose promotional content' })
  whyChoose() {
    return this.parcel.getWhyChoose();
  }

  @Public()
  @Get('other-banners/video-content')
  @ApiOperation({ summary: 'Video promotional content' })
  videoContent() {
    return this.parcel.getVideoContent();
  }
}
