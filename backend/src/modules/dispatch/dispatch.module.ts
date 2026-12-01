import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { DispatchController } from './dispatch.controller';
import { DispatchService } from './dispatch.service';
import { DriverSearchService } from './driver-search.service';
import { DispatchProcessor } from './dispatch.processor';
import { TrackingGateway } from './tracking.gateway';

/**
 * Dispatch: customer-requested driver search, the no-driver flow, and the realtime
 * tracking gateway. The DriverSearchService and TrackingGateway are exported so the
 * delivery-man module (offers, live location) and admin (manual assign, live map) reuse
 * them.
 */
@Module({
  imports: [JwtModule.register({})],
  controllers: [DispatchController],
  providers: [
    DispatchService,
    DriverSearchService,
    DispatchProcessor,
    TrackingGateway,
  ],
  exports: [DispatchService, DriverSearchService, TrackingGateway],
})
export class DispatchModule {}
