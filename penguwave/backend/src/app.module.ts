import { Module } from '@nestjs/common';
import { APP_FILTER } from '@nestjs/core';
import { ConfigModule } from '@nestjs/config';
import { AllExceptionsFilter } from './common/all-exceptions.filter.js';
import { SecurityLogModule } from './common/security-log.service.js';
import { validateEnvironment } from './config/environment.js';
import { HealthController } from './health/health.controller.js';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      // Tests set their own variables and must never read the real .env.
      ignoreEnvFile: process.env.NODE_ENV === 'test',
      validate: validateEnvironment,
      // Serve only the validated variables, not the rest of process.env.
      skipProcessEnv: true,
    }),
    SecurityLogModule,
  ],
  controllers: [HealthController],
  providers: [{ provide: APP_FILTER, useClass: AllExceptionsFilter }],
})
export class AppModule {}
