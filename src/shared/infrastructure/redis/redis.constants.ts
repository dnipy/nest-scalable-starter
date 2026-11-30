/** Injection tokens for every Redis client the app owns. */
export const REDIS_CACHE = 'REDIS_CACHE'; // disposable cache instance (fail fast, fail open)
export const REDIS_DATA = 'REDIS_DATA'; // persistent instance: OTP, counters, locks, throttler
export const REDIS_QUEUE = 'REDIS_QUEUE'; // persistent instance: BullMQ only (maxRetriesPerRequest: null)
export const REDIS_PUB = 'REDIS_PUB';
export const REDIS_SUB = 'REDIS_SUB';
export const REDIS_WS_PUB = 'REDIS_WS_PUB';
export const REDIS_WS_SUB = 'REDIS_WS_SUB';

/** Internal: array of every client above, so the lifecycle service can close them all. */
export const REDIS_CLIENTS = 'REDIS_CLIENTS';
