import { NestExpressApplication } from '@nestjs/platform-express';
import { NestFactory } from '@nestjs/core';
import { Logger } from 'nestjs-pino';
import { ValidationPipe } from '@nestjs/common';

import { ApiModule } from './api.module';

import { configureRuntime } from 'src/shared/runtime/bootstrap/configure-runtime';

import { GlobalExceptionFilter } from 'src/shared/http/filters/exception.filter';
import { validationExceptionFactory } from 'src/shared/http/exceptions/validation-exception.factory';

import { ErrorTrackingService } from 'src/shared/observability/error-tracking/error-tracking.service';
import { BullBoardService } from 'src/shared/infrastructure/queue/bull-board.service';
import { setupSwagger } from 'src/shared/http/docs/swagger';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(ApiModule, {
    bufferLogs: true,
  });

  configureRuntime(app, 'API');

  const logger = app.get(Logger);

  app.set('trust proxy', 1);

  app.enableCors({
    origin: '*',
  });

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      exceptionFactory: validationExceptionFactory,
    }),
  );

  app.useGlobalFilters(
    new GlobalExceptionFilter(app.get(ErrorTrackingService)),
  );

  app.get(BullBoardService).setup(app.getHttpAdapter().getInstance());

  setupSwagger(app);
  await app.listen(process.env.PORT ?? 3000);

  logger.log(`API listening on port ${process.env.PORT ?? 3000}`);
}

bootstrap().catch((error) => {
  console.error('Failed to bootstrap API:', error);
  process.exitCode = 1;
});
