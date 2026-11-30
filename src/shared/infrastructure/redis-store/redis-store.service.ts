import { Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';
import { REDIS_DATA } from '../redis/redis.constants';

/**
 * Thin wrapper over the PERSISTENT Redis (noeviction + AOF).
 * Use for OTP state, counters, sessions, anything that must survive pressure.
 *
 * Unlike CacheService this does NOT swallow errors: if Redis is down you
 * want to know (and usually fail closed). The client has a 2s command timeout
 * and 3 retries, so callers get an error instead of hanging.
 *
 * Reminder: the persistent instance rejects writes when full, so give every
 * key a TTL unless it truly must live forever.
 */
@Injectable()
export class RedisStoreService {
  private readonly prefix: string;

  constructor(
    @Inject(REDIS_DATA) private readonly redis: Redis,
    config: ConfigService,
  ) {
    this.prefix = config.get<string>('REDIS_KEY_PREFIX', '');
  }

  private k(key: string): string {
    return this.prefix + key;
  }

  async get(key: string): Promise<string | null> {
    return this.redis.get(this.k(key));
  }

  /** Set a key with TTL (default 60s). */
  async set(key: string, value: string, ttl = 60): Promise<void> {
    await this.redis.set(this.k(key), value, 'EX', ttl);
  }

  /** Set only if the key does NOT exist. Returns true if this call set it. */
  async setNX(key: string, value: string, ttl = 60): Promise<boolean> {
    const res = await this.redis.set(this.k(key), value, 'EX', ttl, 'NX');
    return res === 'OK';
  }

  async del(key: string): Promise<void> {
    await this.redis.del(this.k(key));
  }

  async incr(key: string): Promise<number> {
    return this.redis.incr(this.k(key));
  }

  async incrby(key: string, value: number): Promise<number> {
    return this.redis.incrby(this.k(key), value);
  }

  async decrby(key: string, value: number): Promise<number> {
    return this.redis.decrby(this.k(key), value);
  }

  async expire(key: string, ttl: number): Promise<void> {
    await this.redis.expire(this.k(key), ttl);
  }

  /** Remaining TTL in seconds (-1 = no expiry, -2 = key missing). */
  async ttl(key: string): Promise<number> {
    return this.redis.ttl(this.k(key));
  }

  async hget(hash: string, field: string): Promise<string | null> {
    return this.redis.hget(this.k(hash), field);
  }

  async hset(
    hash: string,
    field: string,
    value: number | string,
  ): Promise<void> {
    await this.redis.hset(this.k(hash), field, value);
  }

  async hincrby(hash: string, field: string, value = 1): Promise<number> {
    return this.redis.hincrby(this.k(hash), field, value);
  }

  async hgetall(hash: string): Promise<Record<string, string>> {
    return this.redis.hgetall(this.k(hash));
  }

  /**
   * Replacement for KEYS. Uses SCAN, so it never blocks Redis, but it still
   * walks the whole keyspace. Fine for admin tooling, not for hot paths.
   * Returned keys have the env prefix stripped.
   */
  async scanKeys(pattern: string): Promise<string[]> {
    const found = new Set<string>();
    const stream = this.redis.scanStream({
      match: this.k(pattern),
      count: 200,
    });
    for await (const batch of stream as AsyncIterable<string[]>) {
      for (const key of batch) found.add(key.slice(this.prefix.length));
    }
    return [...found];
  }

  /** Run a Lua script. Keys are prefixed for you; pass values in `args`. */
  async eval(
    script: string,
    keys: string[],
    args: Array<string | number> = [],
  ): Promise<unknown> {
    return this.redis.eval(
      script,
      keys.length,
      ...keys.map((key) => this.k(key)),
      ...args,
    );
  }
}
