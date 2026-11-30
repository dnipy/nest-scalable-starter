import { Inject, Injectable, OnApplicationShutdown } from '@nestjs/common';
import Redis from 'ioredis';
import { Logger } from 'nestjs-pino';
import { REDIS_CLIENTS } from './redis.constants';

const QUIT_TIMEOUT_MS = 3_000;

/**
 * Owns shutdown of EVERY Redis client in the app.
 *
 * Runs in onApplicationShutdown, i.e. after onModuleDestroy and
 * beforeApplicationShutdown handlers, so in-flight work can still use Redis
 * while the app drains. Don't call redis.disconnect() anywhere else.
 */
@Injectable()
export class RedisLifecycle implements OnApplicationShutdown {
  constructor(
    @Inject(REDIS_CLIENTS) private readonly clients: Redis[],
    private readonly logger: Logger,
  ) {}

  async onApplicationShutdown(): Promise<void> {
    await Promise.allSettled(this.clients.map((client) => this.close(client)));
    this.logger.log('all clients closed', 'RedisLifecycle');
  }

  /** Graceful QUIT, falling back to a hard disconnect if Redis is unreachable. */
  private async close(client: Redis): Promise<void> {
    if (client.status === 'end') return;

    let timer: NodeJS.Timeout | undefined;
    try {
      await Promise.race([
        client.quit(),
        new Promise<never>((_, reject) => {
          timer = setTimeout(
            () => reject(new Error('quit timeout')),
            QUIT_TIMEOUT_MS,
          );
        }),
      ]);
    } catch {
      client.disconnect();
    } finally {
      if (timer) clearTimeout(timer);
    }
  }
}
