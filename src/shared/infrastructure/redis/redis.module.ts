import { FactoryProvider, Global, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';
import { Logger } from 'nestjs-pino';
import { RedisLifecycle } from './redis-lifecycle.service';
import {
  REDIS_CACHE,
  REDIS_CLIENTS,
  REDIS_DATA,
  REDIS_PUB,
  REDIS_QUEUE,
  REDIS_SUB,
  REDIS_WS_PUB,
  REDIS_WS_SUB,
} from './redis.constants';
import { createRedisClient, RedisProfile, RedisTarget } from './redis.factory';

const redisProvider = (
  name: string,
  token: string,
  target: RedisTarget,
  profile: RedisProfile,
): FactoryProvider<Redis> => ({
  provide: token,
  inject: [ConfigService, Logger],
  useFactory: (config: ConfigService, logger: Logger) =>
    createRedisClient({ name, target, profile, config, logger }),
});

const ALL_CLIENTS = [
  REDIS_CACHE,
  REDIS_DATA,
  REDIS_QUEUE,
  REDIS_PUB,
  REDIS_SUB,
  REDIS_WS_PUB,
  REDIS_WS_SUB,
];

@Global()
@Module({
  providers: [
    // Disposable instance
    redisProvider('cache', REDIS_CACHE, 'cache', 'cache'),

    // Persistent instance, one client per job so their failure modes don't mix
    redisProvider('data', REDIS_DATA, 'data', 'data'),
    redisProvider('queue', REDIS_QUEUE, 'data', 'queue'),
    redisProvider('pub', REDIS_PUB, 'data', 'pubsub'),
    redisProvider('sub', REDIS_SUB, 'data', 'pubsub'),
    redisProvider('ws-pub', REDIS_WS_PUB, 'data', 'pubsub'),
    redisProvider('ws-sub', REDIS_WS_SUB, 'data', 'pubsub'),

    {
      provide: REDIS_CLIENTS,
      inject: ALL_CLIENTS,
      useFactory: (...clients: Redis[]) => clients,
    },
    RedisLifecycle,
  ],
  exports: ALL_CLIENTS,
})
export class AppRedisModule {}
