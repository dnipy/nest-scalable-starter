import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import Redis from 'ioredis';
import { AppRedisModule } from '../redis/redis.module';
import { REDIS_QUEUE } from '../redis/redis.constants';
import { BullBoardService } from './bull-board.service';

@Module({
  imports: [
    BullModule.forRootAsync({
      imports: [AppRedisModule],
      inject: [REDIS_QUEUE],
      useFactory: (connection: Redis) => ({ connection }),
    }),
    BullModule.registerQueue({
      name: 'subscription-renewal',
      defaultJobOptions: {
        attempts: 3,
        removeOnComplete: 1000,
        removeOnFail: 5000,
        backoff: {
          type: 'exponential',
          delay: 3000,
        },
      },
    }),
  ],
  providers: [BullBoardService],
  exports: [BullModule],
})
export class QueueModule {}
