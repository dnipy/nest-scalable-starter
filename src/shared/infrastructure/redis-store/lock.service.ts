import { Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { RedisStoreService } from './redis-store.service';

/** Delete the lock only if we still own it (value matches our token). */
const RELEASE_LUA = `
if redis.call('GET', KEYS[1]) == ARGV[1] then
  return redis.call('DEL', KEYS[1])
end
return 0
`;

export type LockResult<T> = { acquired: true; result: T } | { acquired: false };

/**
 * Single-instance Redis lock (SET NX EX + token + compare-and-delete).
 *
 * Good for: dedupe cron jobs, stop double-submits, "only one worker renews this subscription".
 * Not good for: hard mutual exclusion. There is no auto-renew, so if your work
 * outlives the TTL, someone else can take the lock. Pick a TTL comfortably
 * above the worst-case duration. Release is still safe (the token check
 * means you never delete someone else's lock).
 */
@Injectable()
export class LockService {
  constructor(private readonly store: RedisStoreService) {}

  /** Returns a token if acquired, otherwise null. Pass the token to release(). */
  async acquire(key: string, ttlSec: number): Promise<string | null> {
    const token = randomUUID();
    return (await this.store.setNX(key, token, ttlSec)) ? token : null;
  }

  /** True if we released our own lock; false if it had expired or been taken over. */
  async release(key: string, token: string): Promise<boolean> {
    const res = await this.store.eval(RELEASE_LUA, [key], [token]);
    return res === 1;
  }

  /** Acquire, run, always release. `{ acquired: false }` means someone else holds it. */
  async withLock<T>(
    key: string,
    ttlSec: number,
    fn: () => Promise<T>,
  ): Promise<LockResult<T>> {
    const token = await this.acquire(key, ttlSec);
    if (!token) return { acquired: false };

    try {
      return { acquired: true, result: await fn() };
    } finally {
      // If release fails (Redis blip) the TTL cleans up, so don't mask fn()'s outcome.
      await this.release(key, token).catch(() => undefined);
    }
  }
}
