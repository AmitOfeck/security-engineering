import { ConsoleLogger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import type { NestExpressApplication } from '@nestjs/platform-express';
import type { Environment } from './config/environment.js';

// One JSON object per line on stdout (D-21, D-30).
const logger = new ConsoleLogger({ json: true });

async function bootstrap() {
  // Imported here, not at the top: configuration is validated while the
  // module loads, and a failure there must also be logged as JSON below.
  const { AppModule } = await import('./app.module.js');
  const { configureApp } = await import('./app.setup.js');
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    logger,
  });
  configureApp(app);
  const config = app.get<ConfigService<Environment, true>>(ConfigService);
  await app.listen(config.get('PORT', { infer: true }));
}

try {
  await bootstrap();
} catch (error) {
  // Startup failures (invalid configuration, seed errors) end the process.
  // Their messages name variables and rules, never secret values.
  logger.fatal(
    error instanceof Error ? error.message : String(error),
    'Bootstrap',
  );
  process.exit(1);
}
