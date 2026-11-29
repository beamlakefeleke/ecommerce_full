import {
  Controller,
  DefaultValuePipe,
  Get,
  ParseFloatPipe,
  Query,
} from '@nestjs/common';
import { ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { Public } from '../../common/auth/auth.decorators';
import { LocationService } from './location.service';

/**
 * Location routes mirror the Flutter location data source (under /api/v1, public):
 *   GET /config/geocode-api?lat=&lng=
 *   GET /config/get-zone-id?lat=&lng=
 *   GET /config/place-api-autocomplete?search_text=
 *   GET /config/place-api-details?placeid=
 */
@ApiTags('location')
@Controller('config')
export class LocationController {
  constructor(private readonly location: LocationService) {}

  @Public()
  @Get('geocode-api')
  @ApiOperation({ summary: 'Reverse-geocode a coordinate to a formatted address' })
  @ApiQuery({ name: 'lat' })
  @ApiQuery({ name: 'lng' })
  geocode(
    @Query('lat', ParseFloatPipe) lat: number,
    @Query('lng', ParseFloatPipe) lng: number,
  ) {
    return this.location.geocode(lat, lng);
  }

  @Public()
  @Get('get-zone-id')
  @ApiOperation({ summary: 'Resolve zone id(s) for a coordinate (PostGIS)' })
  @ApiQuery({ name: 'lat' })
  @ApiQuery({ name: 'lng' })
  getZone(
    @Query('lat', ParseFloatPipe) lat: number,
    @Query('lng', ParseFloatPipe) lng: number,
  ) {
    return this.location.getZone(lat, lng);
  }

  @Public()
  @Get('place-api-autocomplete')
  @ApiOperation({ summary: 'Place search autocomplete predictions' })
  @ApiQuery({ name: 'search_text' })
  searchLocation(
    @Query('search_text', new DefaultValuePipe('')) text: string,
  ) {
    return this.location.searchLocation(text);
  }

  @Public()
  @Get('place-api-details')
  @ApiOperation({ summary: 'Resolve a place id to lat/lng' })
  @ApiQuery({ name: 'placeid' })
  placeDetails(@Query('placeid', new DefaultValuePipe('')) placeId: string) {
    return this.location.placeDetails(placeId);
  }
}
