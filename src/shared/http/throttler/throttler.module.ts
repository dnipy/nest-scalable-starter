import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { ThrottlerStorageRedisService } from '@nest-lab/throttler-storage-redis';
import Redis from 'ioredis';
import { Logger } from 'nestjs-pino';
import { AppRedisModule } from '../../infrastructure/redis/redis.module';
import { REDIS_DATA } from '../../infrastructure/redis/redis.constants';
import { FailOpenThrottlerStorage } from './fail-open-throttler.storage';

@Module({
  imports: [
    ThrottlerModule.forRootAsync({
      imports: [AppRedisModule],
      inject: [REDIS_DATA, Logger],
      useFactory: (redis: Redis, logger: Logger) => ({
        throttlers: [
          {
            ttl: 60_000,
            limit: 100,
          },
        ],
        // Counters live on the persistent instance so cache eviction can't reset them.
        storage: new FailOpenThrottlerStorage(
          new ThrottlerStorageRedisService(redis),
          logger,
        ),
      }),
    }),
  ],
  providers: [
    {
      provide: APP_GUARD,
      useClass: ThrottlerGuard,
    },
  ],
  exports: [ThrottlerModule],
})
export class AppThrottlerModule {}
