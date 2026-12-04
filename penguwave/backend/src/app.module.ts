import { Module } from '@nestjs/common';
import { APP_FILTER, APP_PIPE } from '@nestjs/core';
import { ConfigModule } from '@nestjs/config';
import { AuthModule } from './auth/auth.module.js';
import { StrictValidationPipe } from './common/strict-validation.pipe.js';
import { AllExceptionsFilter } from './common/all-exceptions.filter.js';
import { SecurityLogModule } from './common/security-log.service.js';
import { validateEnvironment } from './config/environment.js';
import { DatabaseModule } from './database/database.module.js';
import { EventsModule } from './events/events.module.js';
import { HealthController } from './health/health.controller.js';
import { SeedModule } from './seed/seed.module.js';
import { UsersModule } from './users/users.module.js';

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
    DatabaseModule,
    SeedModule,
    AuthModule,
    EventsModule,
    UsersModule,
  ],
  controllers: [HealthController],
  providers: [
    { provide: APP_FILTER, useClass: AllExceptionsFilter },
    {
      // Every body, query and parameter is validated against its DTO;
      // unknown fields are rejected, not silently dropped (D-1).
      provide: APP_PIPE,
      useValue: new StrictValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    },
  ],
})
export class AppModule {}
