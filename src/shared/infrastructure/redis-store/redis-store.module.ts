import { Module } from '@nestjs/common';
import { RedisStoreService } from './redis-store.service';
import { LockService } from './lock.service';
import { RateLimiterService } from './rate-limiter.service';

@Module({
  providers: [RedisStoreService, RateLimiterService, LockService],
  exports: [RedisStoreService, RateLimiterService, LockService],
})
export class RedisStoreModule {}
