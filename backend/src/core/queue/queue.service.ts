import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  Job,
  JobsOptions,
  Queue,
  QueueOptions,
  Worker,
  WorkerOptions,
} from 'bullmq';
import {
  ALL_QUEUE_NAMES,
  DEFAULT_JOB_OPTIONS,
  QueueName,
} from './queue.constants';

type Processor<T> = (job: Job<T>) => Promise<unknown>;

/**
 * BullMQ wrapper. Owns one Queue per name and lets feature modules both enqueue jobs and
 * register a worker (processor) for a queue.
 *
 * Resilient like RedisService: if Redis is unreachable the connection simply retries in
 * the background; enqueue failures are logged and swallowed so a transient Redis outage
 * never breaks a request path (the job is skipped, not the HTTP response).
 *
 * BullMQ requires a dedicated ioredis connection with maxRetriesPerRequest=null, so this
 * service builds its own connection options rather than sharing the cache client.
 */
@Injectable()
export class QueueService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(QueueService.name);
  private readonly queues = new Map<QueueName, Queue>();
  private readonly workers: Worker[] = [];

  constructor(private readonly config: ConfigService) {}

  onModuleInit(): void {
    for (const name of ALL_QUEUE_NAMES) {
      this.queues.set(name, new Queue(name, this.queueOptions()));
    }
  }

  async onModuleDestroy(): Promise<void> {
    await Promise.allSettled([
      ...this.workers.map((w) => w.close()),
      ...[...this.queues.values()].map((q) => q.close()),
    ]);
  }

  /** Enqueue a job. Returns false (and logs once) if Redis is unavailable. */
  async enqueue<T>(
    queue: QueueName,
    jobName: string,
    data: T,
    opts?: JobsOptions,
  ): Promise<boolean> {
    const q = this.queues.get(queue);
    if (!q) {
      this.logger.warn(`enqueue to unknown queue "${queue}" ignored`);
      return false;
    }
    try {
      await q.add(jobName, data, { ...DEFAULT_JOB_OPTIONS, ...opts });
      return true;
    } catch (err) {
      this.logger.warn(
        `enqueue ${queue}/${jobName} failed (Redis down?): ${(err as Error).message}`,
      );
      return false;
    }
  }

  /** Register a worker for a queue. Feature modules call this in onModuleInit. */
  registerWorker<T>(
    queue: QueueName,
    processor: Processor<T>,
    opts?: Partial<WorkerOptions>,
  ): Worker<T> {
    const worker = new Worker<T>(queue, processor, {
      connection: this.connection(),
      concurrency: 5,
      ...opts,
    });
    worker.on('failed', (job, err) => {
      this.logger.warn(
        `job ${queue}/${job?.name} #${job?.id} failed: ${err.message}`,
      );
    });
    this.workers.push(worker as unknown as Worker);
    return worker;
  }

  private queueOptions(): QueueOptions {
    return {
      connection: this.connection(),
      defaultJobOptions: DEFAULT_JOB_OPTIONS,
    };
  }

  private connection() {
    return {
      host: this.config.get<string>('redis.host'),
      port: this.config.get<number>('redis.port'),
      password: this.config.get<string>('redis.password'),
      maxRetriesPerRequest: null,
    };
  }
}
