import type { INestApplication } from '@nestjs/common';

/**
 * Application-level settings shared by main.ts and the e2e tests, so the
 * tests exercise exactly the pipeline that runs in production.
 */
export function configureApp(app: INestApplication): void {
  app.setGlobalPrefix('api');
}
