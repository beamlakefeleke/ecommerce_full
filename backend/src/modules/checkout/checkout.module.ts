import { Module } from '@nestjs/common';
import { DispatchModule } from '../dispatch/dispatch.module';
import { CheckoutController } from './checkout.controller';
import { CheckoutService } from './checkout.service';
import { PricingService } from './pricing.service';

@Module({
  imports: [DispatchModule],
  controllers: [CheckoutController],
  providers: [CheckoutService, PricingService],
  exports: [CheckoutService, PricingService],
})
export class CheckoutModule {}
