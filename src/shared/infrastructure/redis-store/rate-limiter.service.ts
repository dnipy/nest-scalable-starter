import { Injectable } from '@nestjs/common';
import { RedisStoreService } from './redis-store.service';

/**
 * INCR + EXPIRE in one atomic step. The old version did them as two calls, so a
 * crash in between left a counter with no TTL and locked that user out forever.
 * The TTL < 0 check also self-heals any counter that already lost its expiry.
 */
const CONSUME_LUA = `
local count = redis.call('INCR', KEYS[1])
if count == 1 or redis.call('TTL', KEYS[1]) < 0 then
  redis.call('EXPIRE', KEYS[1], ARGV[1])
end
return { count, redis.call('TTL', KEYS[1]) }
`;

export interface RateLimitResult {
  allowed: boolean;
  count: number;
  limit: number;
  remaining: number;
  /** Seconds until the window resets. Use for a Retry-After header. */
  retryAfterSec: number;
}

/**
 * Fixed-window limiter on the persistent instance, so counters can't be evicted.
 * Errors propagate: if Redis is down this FAILS CLOSED. For OTP / login
 * limits that's what you want; catch in the caller if a feature should fail open.
 */
@Injectable()
export class RateLimiterService {
  constructor(private readonly store: RedisStoreService) {}

  async consume(
    key: string,
    limit: number,
    windowSec: number,
  ): Promise<RateLimitResult> {
    const [count, ttl] = (await this.store.eval(
      CONSUME_LUA,
      [key],
      [windowSec],
    )) as [number, number];

    return {
      allowed: count <= limit,
      count,
      limit,
      remaining: Math.max(0, limit - count),
      retryAfterSec: Math.max(0, ttl),
    };
  }

  /** Drop-in for the old CacheService.checkRateLimit. */
  async checkRateLimit(
    key: string,
    limit: number,
    windowSec: number,
  ): Promise<boolean> {
    return (await this.consume(key, limit, windowSec)).allowed;
  }
}
