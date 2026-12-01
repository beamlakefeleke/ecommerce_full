import { Module } from '@nestjs/common';
import { ZoneController } from './zone.controller';
import { ZoneListService } from './zone.service';

@Module({
  controllers: [ZoneController],
  providers: [ZoneListService],
  exports: [ZoneListService],
})
export class ZoneModule {}
