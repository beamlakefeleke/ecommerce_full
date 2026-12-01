import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { OrderModule } from '../order/order.module';
import { VendorAuthController } from './vendor-auth.controller';
import { VendorController } from './vendor.controller';
import { VendorWalletController } from './vendor-wallet.controller';
import { VendorExtrasController } from './vendor-extras.controller';
import { VendorAuthService } from './services/vendor-auth.service';
import { VendorStoreService } from './services/vendor-store.service';
import { VendorItemService } from './services/vendor-item.service';
import { VendorOrderService } from './services/vendor-order.service';
import { VendorWalletService } from './services/vendor-wallet.service';
import { VendorMarketingService } from './services/vendor-marketing.service';
import { VendorStaffService } from './services/vendor-staff.service';
import { VendorAdsService } from './services/vendor-ads.service';

/**
 * Vendor API: auth/onboarding, store, items (with trash/variants), orders (via the shared
 * order state machine), wallet and withdrawals. TokenService comes from AuthModule;
 * OrderStateService from OrderModule.
 */
@Module({
  imports: [AuthModule, OrderModule],
  controllers: [
    VendorAuthController,
    VendorController,
    VendorWalletController,
    VendorExtrasController,
  ],
  providers: [
    VendorAuthService,
    VendorStoreService,
    VendorItemService,
    VendorOrderService,
    VendorWalletService,
    VendorMarketingService,
    VendorStaffService,
    VendorAdsService,
  ],
  exports: [VendorAuthService],
})
export class VendorModule {}
