import { Module } from '@nestjs/common';
import { AddressController } from './address.controller';
import { AddressService } from './address.service';
import { ZoneService } from './zone.service';

@Module({
  controllers: [AddressController],
  providers: [AddressService, ZoneService],
  exports: [AddressService, ZoneService],
})
export class AddressModule {}
