import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { Job } from 'bullmq';
import { QueueService } from '../../core/queue/queue.service';
import { QUEUE_NAMES } from '../../core/queue/queue.constants';
import { DispatchService } from './dispatch.service';

interface RoundTimeoutJob {
  requestId: number;
  round: number;
}

/**
 * Processes dispatch round timeouts. When a round's offer window elapses and no driver
 * accepted, the next (wider) round runs; after the last round the request is marked
 * `no_driver`. runRound is idempotent against an already-assigned/closed request, so a
 * late-firing timer does nothing harmful.
 */
@Injectable()
export class DispatchProcessor implements OnModuleInit {
  private readonly logger = new Logger(DispatchProcessor.name);

  constructor(
    private readonly queue: QueueService,
    private readonly dispatch: DispatchService,
  ) {}

  onModuleInit(): void {
    this.queue.registerWorker<RoundTimeoutJob>(
      QUEUE_NAMES.DISPATCH,
      (job: Job<RoundTimeoutJob>) => this.handle(job),
      { concurrency: 10 },
    );
  }

  private async handle(job: Job<RoundTimeoutJob>): Promise<void> {
    if (job.name !== 'round-timeout') return;
    await this.dispatch.runRound(job.data.requestId);
  }
}
