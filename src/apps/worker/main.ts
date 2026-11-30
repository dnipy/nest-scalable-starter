import { NestFactory } from '@nestjs/core';

import { WorkerModule } from './worker.module';

import { configureRuntime } from 'src/shared/runtime/bootstrap/configure-runtime';

async function bootstrap() {
  const app = await NestFactory.createApplicationContext(WorkerModule, {
    bufferLogs: true,
  });

  configureRuntime(app, 'Worker');
}

bootstrap().catch((error) => {
  console.error('Failed to bootstrap Worker:', error);
  process.exitCode = 1;
});
