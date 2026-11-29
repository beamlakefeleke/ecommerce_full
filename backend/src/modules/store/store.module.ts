import { Module } from '@nestjs/common';
import { ItemModule } from '@modules/item/item.module';
import { StoreController } from './store.controller';
import { StoreService } from './store.service';

@Module({
  imports: [ItemModule],
  controllers: [StoreController],
  providers: [StoreService],
  exports: [StoreService],
})
export class StoreModule {}
