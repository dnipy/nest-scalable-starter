import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { Logger } from 'nestjs-pino';
import { hostname } from 'node:os';
import { CacheService } from 'src/shared/infrastructure/cache/cache.service';

@Injectable()
export class SchedulerHeartbeatService
  implements OnModuleInit, OnModuleDestroy
{
  private timer?: NodeJS.Timeout;
  private inFlight = false;

  private readonly key = `monitor:scheduler:heartbeat:${hostname()}:${process.pid}`;

  constructor(
    private readonly cache: CacheService,
    private readonly logger: Logger
  ) {}

  async onModuleInit(): Promise<void> {
    this.logger.log({ key: this.key }, 'Scheduler heartbeat started');

    await this.beat();

    this.timer = setInterval(() => {
      void this.beat();
    }, 5_000);

    this.timer.unref();
  }

  private async beat(): Promise<void> {
    if (this.inFlight) return;

    this.inFlight = true;

    try {
      await this.cache.set(this.key, Date.now().toString(), 15);
    } catch (error) {
      this.logger.error(
        { err: error, key: this.key },
        'Failed to update scheduler heartbeat'
      );
    } finally {
      this.inFlight = false;
    }
  }

  onModuleDestroy(): void {
    if (this.timer) {
      clearInterval(this.timer);
    }

    this.logger.log({ key: this.key }, 'Scheduler heartbeat stopped');
  }
}
