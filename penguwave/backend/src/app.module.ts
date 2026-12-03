import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { SecurityLogModule } from './common/security-log.service.js';
import { validateEnvironment } from './config/environment.js';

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
})
export class AppModule {}
