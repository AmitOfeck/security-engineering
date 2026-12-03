import type { INestApplication, LoggerService, Type } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/app.setup.js';

/** Collects everything the app logs, so tests can assert on it. */
export class CapturingLogger implements LoggerService {
  readonly entries: unknown[] = [];
  log = (...args: unknown[]) => this.entries.push(args);
  error = (...args: unknown[]) => this.entries.push(args);
  warn = (...args: unknown[]) => this.entries.push(args);
  debug = (...args: unknown[]) => this.entries.push(args);
  verbose = (...args: unknown[]) => this.entries.push(args);
  fatal = (...args: unknown[]) => this.entries.push(args);
}

/**
 * Boots the real AppModule with the same setup as main.ts. Extra controllers
 * are test-only routes used to exercise the pipeline.
 */
export async function createTestApp(
  options: { controllers?: Type[]; logger?: LoggerService } = {},
): Promise<INestApplication> {
  const moduleRef = await Test.createTestingModule({
    imports: [AppModule],
    controllers: options.controllers ?? [],
  }).compile();
  const app = moduleRef.createNestApplication<NestExpressApplication>({
    logger: options.logger ?? false,
  });
  configureApp(app);
  return app.init();
}
