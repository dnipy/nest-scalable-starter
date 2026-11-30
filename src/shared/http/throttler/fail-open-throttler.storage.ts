import { ThrottlerStorage } from '@nestjs/throttler';
import { Logger } from 'nestjs-pino';

type ThrottlerRecord = Awaited<ReturnType<ThrottlerStorage['increment']>>;

/** The throttler runs on every request, so it gets a much tighter budget than the 2s client default. */
const INCREMENT_TIMEOUT_MS = 300;

/**
 * The global throttler runs on EVERY request. Without this, a Redis blip turns
 * into a 500 (or a 2s stall) on every endpoint. With it, a Redis failure or
 * slowdown just means "not throttled for a moment" and gets logged.
 *
 * This is for the broad 100 req/min guard only. Security limits (OTP, login)
 * go through RateLimiterService, which deliberately fails closed.
 *
 * Assumes @nestjs/throttler v5+ (increment takes 5 args).
 */
export class FailOpenThrottlerStorage implements ThrottlerStorage {
  constructor(
    private readonly inner: ThrottlerStorage,
    private readonly logger: Logger,
  ) {}

  async increment(
    key: string,
    ttl: number,
    limit: number,
    blockDuration: number,
    throttlerName: string,
  ): Promise<ThrottlerRecord> {
    try {
      return await this.withTimeout(
        this.inner.increment(key, ttl, limit, blockDuration, throttlerName),
      );
    } catch (err) {
      this.logger.warn(
        `storage unavailable, skipping throttle: ${(err as Error).message}`,
        'Throttler',
      );
      return {
        totalHits: 0,
        timeToExpire: 0,
        isBlocked: false,
        timeToBlockExpire: 0,
      };
    }
  }

  private withTimeout<T>(promise: Promise<T>): Promise<T> {
    let timer: NodeJS.Timeout | undefined;
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(
        () => reject(new Error(`timed out after ${INCREMENT_TIMEOUT_MS}ms`)),
        INCREMENT_TIMEOUT_MS,
      );
    });
    return Promise.race([promise, timeout]).finally(() => {
      if (timer) clearTimeout(timer);
    });
  }
}
