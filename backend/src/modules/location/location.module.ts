import { Module } from '@nestjs/common';
import { AddressModule } from '@modules/address/address.module';
import { LocationController } from './location.controller';
import { LocationService } from './location.service';

@Module({
  imports: [AddressModule], // for the shared ZoneService (PostGIS)
  controllers: [LocationController],
  providers: [LocationService],
  exports: [LocationService],
})
export class LocationModule {}
