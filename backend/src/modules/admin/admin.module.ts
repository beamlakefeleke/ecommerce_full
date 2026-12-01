import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { OrderModule } from '../order/order.module';
import { DispatchModule } from '../dispatch/dispatch.module';
import { AdminAuthController } from './controllers/admin-auth.controller';
import { AdminApprovalController } from './controllers/admin-approval.controller';
import { AdminCatalogController } from './controllers/admin-catalog.controller';
import { AdminOrderController } from './controllers/admin-order.controller';
import { AdminReportController } from './controllers/admin-report.controller';
import { AdminUserController } from './controllers/admin-user.controller';
import { AdminFinanceController } from './controllers/admin-finance.controller';
import { AdminSettingsController } from './controllers/admin-settings.controller';
import { AdminStaffController } from './controllers/admin-staff.controller';
import { AdminCatalogCrudController } from './controllers/admin-catalog-crud.controller';
import { AdminMarketingController } from './controllers/admin-marketing.controller';
import { AdminModerationController } from './controllers/admin-moderation.controller';
import { AdminAuthService } from './services/admin-auth.service';
import { AdminApprovalService } from './services/admin-approval.service';
import { AdminAuditService } from './services/admin-audit.service';
import { AdminCatalogService } from './services/admin-catalog.service';
import { AdminOrderService } from './services/admin-order.service';
import { AdminReportService } from './services/admin-report.service';
import { AdminUserService } from './services/admin-user.service';
import { AdminFinanceService } from './services/admin-finance.service';
import { AdminSettingsService } from './services/admin-settings.service';
import { AdminStaffService } from './services/admin-staff.service';
import { AdminCatalogCrudService } from './services/admin-catalog-crud.service';
import { AdminMarketingService } from './services/admin-marketing.service';
import { AdminModerationService } from './services/admin-moderation.service';

/**
 * Admin / staff API. Built in slices: auth + approval queue first; catalog, orders,
 * finance, marketing, settings and reports controllers are added to this module next.
 * TokenService comes from AuthModule; audit/approval are local services.
 */
@Module({
  imports: [AuthModule, OrderModule, DispatchModule],
  controllers: [
    AdminAuthController,
    AdminApprovalController,
    AdminCatalogController,
    AdminOrderController,
    AdminReportController,
    AdminUserController,
    AdminFinanceController,
    AdminSettingsController,
    AdminStaffController,
    AdminCatalogCrudController,
    AdminMarketingController,
    AdminModerationController,
  ],
  providers: [
    AdminAuthService,
    AdminApprovalService,
    AdminAuditService,
    AdminCatalogService,
    AdminOrderService,
    AdminReportService,
    AdminUserService,
    AdminFinanceService,
    AdminSettingsService,
    AdminStaffService,
    AdminCatalogCrudService,
    AdminMarketingService,
    AdminModerationService,
  ],
  exports: [AdminAuditService],
})
export class AdminModule {}
