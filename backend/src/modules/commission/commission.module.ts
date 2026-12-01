import { Global, Module } from '@nestjs/common';
import { CommissionService } from './commission.service';

/**
 * Commission resolution is used by checkout (snapshot at placement) and the order state
 * machine (money split on delivery), so it is global.
 */
@Global()
@Module({
  providers: [CommissionService],
  exports: [CommissionService],
})
export class CommissionModule {}
