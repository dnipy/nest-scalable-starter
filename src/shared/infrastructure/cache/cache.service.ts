import { Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';
import { Logger } from 'nestjs-pino';
import { REDIS_CACHE } from '../redis/redis.constants';

/**
 * Cache ONLY. Everything here is allowed to vanish at any time (eviction,
 * restart, flush) and every method FAILS OPEN: if Redis is down you get a miss
 * and the app falls back to the source of truth instead of throwing.
 *
 * Counters, OTP state, locks and rate limits do NOT belong here. Use
 * DataStoreService / RateLimiterService / LockService (persistent instance).
 */
@Injectable()
export class CacheService {
  private readonly prefix: string;

  /** In-process single-flight so a hot key expiring runs the factory once, not N times. */
  private readonly inflight = new Map<string, Promise<unknown>>();

  constructor(
    @Inject(REDIS_CACHE) private readonly redis: Redis,
    config: ConfigService,
    private readonly logger: Logger,
  ) {
    this.prefix = config.get<string>('REDIS_KEY_PREFIX', '');
  }

  private k(key: string): string {
    return this.prefix + key;
  }

  private warn(op: string, key: string, err: unknown): void {
    this.logger.warn(
      `${op} failed for "${key}": ${(err as Error).message}`,
      'CacheService',
    );
  }

  /** Returns null on a miss OR if Redis is unavailable. */
  async get(key: string): Promise<string | null> {
    try {
      return await this.redis.get(this.k(key));
    } catch (err) {
      this.warn('get', key, err);
      return null;
    }
  }

  /** Set a key with TTL (default 60s). Never throws. */
  async set(key: string, value: string, ttl = 60): Promise<void> {
    try {
      await this.redis.set(this.k(key), value, 'EX', ttl);
    } catch (err) {
      this.warn('set', key, err);
    }
  }

  /**
   * Delete keys (UNLINK, non-blocking). Never throws.
   * If this fails, stale data lives until its TTL, so keep TTLs short on anything you invalidate.
   */
  async del(...keys: string[]): Promise<void> {
    if (keys.length === 0) return;
    try {
      await this.redis.unlink(...keys.map((key) => this.k(key)));
    } catch (err) {
      this.warn('del', keys.join(','), err);
    }
  }

  async ttl(key: string): Promise<number> {
    try {
      return await this.redis.ttl(this.k(key));
    } catch (err) {
      this.warn('ttl', key, err);
      return -2;
    }
  }

  /** Delete by glob pattern using SCAN (never KEYS). Returns how many keys were removed. */
  async delByPattern(pattern: string): Promise<number> {
    let deleted = 0;
    try {
      const stream = this.redis.scanStream({
        match: this.k(pattern),
        count: 200,
      });
      for await (const batch of stream as AsyncIterable<string[]>) {
        if (batch.length > 0) deleted += await this.redis.unlink(...batch);
      }
    } catch (err) {
      this.warn('delByPattern', pattern, err);
    }
    return deleted;
  }

  /**
   * Cache-aside with fail-open and single-flight.
   * - Redis down            -> runs the factory, skips caching
   * - Corrupt cached value  -> treated as a miss
   * - Concurrent callers    -> share one factory call (per process)
   * - factory() throws      -> propagates, nothing cached
   * - `undefined` results are not cached (JSON can't represent them); `null` is.
   */
  async remember<T>(
    key: string,
    ttl: number,
    factory: () => Promise<T>,
  ): Promise<T> {
    const cached = await this.get(key);
    if (cached !== null) {
      try {
        return JSON.parse(cached) as T;
      } catch {
        // fall through and rebuild
      }
    }

    const pending = this.inflight.get(key) as Promise<T> | undefined;
    if (pending) return pending;

    // No await between the check above and the set below, so this is race-free.
    const run = (async () => {
      const value = await factory();
      if (value !== undefined) {
        await this.set(key, JSON.stringify(value), ttl);
      }
      return value;
    })().finally(() => this.inflight.delete(key));

    this.inflight.set(key, run);
    return run;
  }
}
