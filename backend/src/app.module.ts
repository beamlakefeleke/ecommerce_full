import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import configuration from './core/config/configuration';
import { PrismaModule } from './core/prisma/prisma.module';
import { RedisModule } from './core/redis/redis.module';
import { StorageModule } from './core/storage/storage.module';
import { QueueModule } from './core/queue/queue.module';
import { SettingsModule } from './core/settings/settings.module';
import { MessagingModule } from './modules/messaging/messaging.module';
import { DispatchModule } from './modules/dispatch/dispatch.module';
import { VendorModule } from './modules/vendor/vendor.module';
import { DeliveryManModule } from './modules/delivery-man/delivery-man.module';
import { AdminModule } from './modules/admin/admin.module';
import { HttpExceptionFilter } from './common/filters/http-exception.filter';
import { ActorGuard } from './common/auth/actor.guard';
import { PermissionGuard } from './common/auth/permission.guard';
import { MethodOverrideMiddleware } from './common/middleware/method-override.middleware';
import { ZoneContextMiddleware } from './common/context/zone-context';
import { AuthModule } from './modules/auth/auth.module';
import { AddressModule } from './modules/address/address.module';
import { ZoneModule } from './modules/zone/zone.module';
import { CampaignModule } from './modules/campaign/campaign.module';
import { CommissionModule } from './modules/commission/commission.module';
import { ReturnsModule } from './modules/returns/returns.module';
import { BannerModule } from './modules/banner/banner.module';
import { CartModule } from './modules/cart/cart.module';
import { CategoryModule } from './modules/category/category.module';
import { ChatModule } from './modules/chat/chat.module';
import { CheckoutModule } from './modules/checkout/checkout.module';
import { CouponModule } from './modules/coupon/coupon.module';
import { FavouriteModule } from './modules/favourite/favourite.module';
import { FlashSaleModule } from './modules/flash-sale/flash-sale.module';
import { ItemModule } from './modules/item/item.module';
import { StoreModule } from './modules/store/store.module';
import { HtmlModule } from './modules/html/html.module';
import { LocationModule } from './modules/location/location.module';
import { LoyaltyModule } from './modules/loyalty/loyalty.module';
import { NotificationModule } from './modules/notification/notification.module';
import { OrderModule } from './modules/order/order.module';
import { ParcelModule } from './modules/parcel/parcel.module';
import { PaymentModule } from './modules/payment/payment.module';
import { ProfileModule } from './modules/profile/profile.module';
import { ReviewModule } from './modules/review/review.module';
import { SearchModule } from './modules/search/search.module';
import { SplashModule } from './modules/splash/splash.module';
import { WalletModule } from './modules/wallet/wallet.module';
import { TaxiModule } from './modules/taxi/taxi.module';
import { HealthController } from './health.controller';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      load: [configuration],
    }),
    ThrottlerModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        throttlers: [
          {
            ttl: (config.get<number>('throttle.ttl') ?? 60) * 1000,
            limit: config.get<number>('throttle.limit') ?? 60,
          },
        ],
      }),
    }),
    PrismaModule,
    RedisModule,
    StorageModule,
    QueueModule,
    SettingsModule,
    MessagingModule,
    AuthModule,
    AddressModule,
    BannerModule,
    CartModule,
    CategoryModule,
    ChatModule,
    CheckoutModule,
    CouponModule,
    FavouriteModule,
    FlashSaleModule,
    ItemModule,
    StoreModule,
    HtmlModule,
    LocationModule,
    LoyaltyModule,
    NotificationModule,
    OrderModule,
    ParcelModule,
    PaymentModule,
    ProfileModule,
    ReviewModule,
    SearchModule,
    SplashModule,
    WalletModule,
    TaxiModule,
    ZoneModule,
    CampaignModule,
    CommissionModule,
    ReturnsModule,
    DispatchModule,
    VendorModule,
    DeliveryManModule,
    AdminModule,
  ],
  controllers: [HealthController],
  providers: [
    { provide: APP_FILTER, useClass: HttpExceptionFilter },
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    // Order matters: authenticate + actor-type check first, then permission check.
    { provide: APP_GUARD, useClass: ActorGuard },
    { provide: APP_GUARD, useClass: PermissionGuard },
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    // Order matters: method-override before anything reads req.method; zone context
    // parses the client's custom headers for every route.
    consumer
      .apply(MethodOverrideMiddleware, ZoneContextMiddleware)
      .forRoutes('{*splat}');
  }
}
