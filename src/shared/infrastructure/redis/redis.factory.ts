import { ConfigService } from '@nestjs/config';
import Redis, { RedisOptions } from 'ioredis';
import { Logger } from 'nestjs-pino';

/** Which physical Redis instance the client connects to. */
export type RedisTarget = 'cache' | 'data';

/** What the client is used for. This decides how it behaves when Redis is slow or down. */
export type RedisProfile = 'cache' | 'data' | 'queue' | 'pubsub';

const PROFILES: Record<RedisProfile, RedisOptions> = {
  // Cache: a request must never wait on Redis. Fail fast; callers fall back to the source of truth.
  cache: {
    maxRetriesPerRequest: 1,
    commandTimeout: 500,
    enableOfflineQueue: false,
  },
  // State (OTP, counters, locks, throttler): a few retries, then error. Never hang a request forever.
  data: {
    maxRetriesPerRequest: 3,
    commandTimeout: 2_000,
  },
  // BullMQ: workers use blocking commands and REQUIRE null here. No commandTimeout either.
  queue: {
    maxRetriesPerRequest: null,
  },
  // Subscribers re-subscribe on reconnect; don't give up on them.
  pubsub: {
    maxRetriesPerRequest: null,
  },
};

/**
 * Reads REDIS_<TARGET>_<NAME> first, then falls back to REDIS_<NAME>.
 * Locally you can set only REDIS_HOST and both targets share one Redis;
 * in prod set REDIS_CACHE_HOST and REDIS_DATA_HOST separately.
 */
function connectionOptions(config: ConfigService, target: RedisTarget): RedisOptions {
  const t = target.toUpperCase();
  const read = (name: string): string | undefined =>
    config.get<string>(`REDIS_${t}_${name}`) ?? config.get<string>(`REDIS_${name}`);

  return {
    host: read('HOST') ?? 'localhost',
    port: Number(read('PORT') ?? 6379),
    username: read('USERNAME'),
    password: read('PASSWORD'),
    db: Number(read('DB') ?? 0),
    ...(String(read('TLS')) === 'true' ? { tls: {} } : {}),
  };
}

export interface CreateRedisClientParams {
  /** Short label used in logs and CLIENT LIST, e.g. "cache", "data", "queue". */
  name: string;
  target: RedisTarget;
  profile: RedisProfile;
  config: ConfigService;
  logger: Logger;
}

export function createRedisClient({
  name,
  target,
  profile,
  config,
  logger,
}: CreateRedisClientParams): Redis {
  const context = `Redis:${name}`;
  const conn = connectionOptions(config, target);

  logger.log(`connecting to ${conn.host}:${conn.port} (${target}/${profile})`, context);

  const redis = new Redis({
    ...conn,
    ...PROFILES[profile],
    connectionName: `${config.get<string>('APP_NAME', 'app')}:${name}`,
    enableReadyCheck: true,
    lazyConnect: false,
    connectTimeout: 10_000,
    keepAlive: 10_000,
    retryStrategy: (times) => Math.min(times * 100, 3_000),
    // After a managed-Redis failover the old primary answers READONLY.
    // Reconnect and re-send the command (it was rejected, so re-sending is safe).
    reconnectOnError: (err) => (err.message.includes('READONLY') ? 2 : false),
  });

  redis.on('ready', () => logger.log('ready', context));
  redis.on('error', (err) => logger.error(err, context));
  redis.on('reconnecting', (delay: number) =>
    logger.warn(`reconnecting in ${delay}ms`, context),
  );
  redis.on('close', () => logger.log('connection closed', context));
  redis.on('end', () => logger.log('ended', context));

  return redis;
}
