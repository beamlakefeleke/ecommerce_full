import { Global, Module } from '@nestjs/common';
import { QueueService } from './queue.service';

/**
 * Global BullMQ access. Feature modules inject QueueService to enqueue jobs and to
 * register workers (SMS/push/email delivery, dispatch rounds, scheduled jobs).
 */
@Global()
@Module({
  providers: [QueueService],
  exports: [QueueService],
})
export class QueueModule {}
