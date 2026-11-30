import { Controller, Get, Inject } from '@nestjs/common';
import Redis from 'ioredis';
import { PinoLogger } from 'nestjs-pino';
import { AppException } from 'src/shared/http/exceptions/app.exception';
import { ErrorCode } from 'src/shared/http/exceptions/error-code.enum';
import { PrismaService } from 'src/shared/infrastructure/database/prisma/prisma.service';
import {
  REDIS_CACHE,
  REDIS_DATA,
} from 'src/shared/infrastructure/redis/redis.constants';
import { ShutdownService } from 'src/shared/runtime/shutdown/shutdown.service';

@Controller('healthz')
export class HealthzController {
  constructor(
    private prisma: PrismaService,
    private readonly logger: PinoLogger,
    private readonly shutdown: ShutdownService,
    @Inject(REDIS_DATA) private readonly redisData: Redis,
    @Inject(REDIS_CACHE) private readonly redisCache: Redis,
  ) {
    this.logger.setContext(HealthzController.name);
  }

  private ping(client: Redis): Promise<boolean> {
    return client
      .ping()
      .then((res) => res === 'PONG')
      .catch(() => false);
  }

  @Get()
  async health() {
    if (this.shutdown.isShuttingDown()) {
      throw new AppException(ErrorCode.SERVICE_UNAVAILABLE, 503);
    }

    const [db_ok, redis_data_ok, redis_cache_ok] = await Promise.all([
      this.prisma.$queryRaw`SELECT 1`.then(() => true).catch(() => false),
      this.ping(this.redisData),
      this.ping(this.redisCache),
    ]);

    // DB + persistent Redis are hard dependencies. The cache is not: the app
    // fails open without it, so a dead cache reports "degraded" but stays in rotation.
    if (!db_ok || !redis_data_ok) {
      this.logger.warn(
        { db_ok, redis_data_ok, redis_cache_ok },
        'health check failed',
      );
      throw new AppException(ErrorCode.SERVICE_UNAVAILABLE, 503);
    }

    return {
      status: redis_cache_ok ? 'ok' : 'degraded',
      db_ok,
      redis_data_ok,
      redis_cache_ok,
    };
  }
}
