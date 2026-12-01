import { Module } from '@nestjs/common';
import { ItemModule } from '../item/item.module';
import { OrderController } from './order.controller';
import { OrderService } from './order.service';
import { OrderStateService } from './order-state.service';

@Module({
  imports: [ItemModule],
  controllers: [OrderController],
  providers: [OrderService, OrderStateService],
  exports: [OrderService, OrderStateService],
})
export class OrderModule {}
