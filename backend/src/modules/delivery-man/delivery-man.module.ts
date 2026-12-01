import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { OrderModule } from '../order/order.module';
import { DispatchModule } from '../dispatch/dispatch.module';
import { DmAuthController } from './dm-auth.controller';
import { DmPublicController } from './dm-public.controller';
import { DeliveryManController } from './delivery-man.controller';
import { DmAuthService } from './services/dm-auth.service';
import { DmProfileService } from './services/dm-profile.service';
import { DmOrderService } from './services/dm-order.service';
import { DmWalletService } from './services/dm-wallet.service';

/**
 * Driver API: auth/onboarding with approval, status/location, delivery offers, orders
 * (via the shared order state machine), and earnings/withdrawals. TokenService from
 * AuthModule; OrderStateService from OrderModule; DispatchService + TrackingGateway from
 * DispatchModule.
 */
@Module({
  imports: [AuthModule, OrderModule, DispatchModule],
  controllers: [DmAuthController, DmPublicController, DeliveryManController],
  providers: [
    DmAuthService,
    DmProfileService,
    DmOrderService,
    DmWalletService,
  ],
  exports: [DmAuthService],
})
export class DeliveryManModule {}
