import { NestFactory } from '@nestjs/core';

import { SchedulerModule } from './scheduler.module';

import { configureRuntime } from 'src/shared/runtime/bootstrap/configure-runtime';

async function bootstrap() {
  const app = await NestFactory.createApplicationContext(SchedulerModule, {
    bufferLogs: true,
  });

  configureRuntime(app, 'Scheduler');
}

bootstrap().catch((error) => {
  console.error('Failed to bootstrap Scheduler:', error);
  process.exitCode = 1;
});
