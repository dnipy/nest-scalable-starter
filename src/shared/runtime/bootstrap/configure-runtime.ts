import { INestApplicationContext } from '@nestjs/common';
import { Logger } from 'nestjs-pino';

export function configureRuntime(app: INestApplicationContext, name: string) {
  const logger = app.get(Logger);

  app.useLogger(logger);
  app.enableShutdownHooks();

  logger.log(`${name} started`);
}
