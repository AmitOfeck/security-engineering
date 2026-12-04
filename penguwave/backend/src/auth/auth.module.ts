import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { ThrottlerModule } from '@nestjs/throttler';
import { TypeOrmModule } from '@nestjs/typeorm';
import { USER_THROTTLER } from '../common/user-throttler.guard.js';
import type { Environment } from '../config/environment.js';
import { UsersModule } from '../users/users.module.js';
import {
  ACCESS_TOKEN_TTL_SECONDS,
  ACCESS_TOKEN_TYPE,
  JWT_AUDIENCE,
  JWT_ISSUER,
} from './auth.constants.js';
import { AUTH_THROTTLERS } from './guards/auth-throttler.guard.js';
import { AuthController } from './controllers/auth.controller.js';
import { AuthGuard } from './guards/auth.guard.js';
import { PermissionsGuard } from './guards/permissions.guard.js';
import { AuthService } from './services/auth.service.js';
import { RefreshToken } from './entities/refresh-token.entity.js';
import { RefreshTokenService } from './services/refresh-token.service.js';

@Module({
  imports: [
    UsersModule,
    TypeOrmModule.forFeature([RefreshToken]),
    // In-memory counters: one instance only. A shared store (e.g. Redis)
    // is needed with several instances (D-63, README). Each guard applies
    // only its own limits: AuthThrottlerGuard the auth ones, UserThrottlerGuard
    // the per-user one (D-80).
    ThrottlerModule.forRoot({
      throttlers: [...AUTH_THROTTLERS, USER_THROTTLER],
      errorMessage: 'Too many requests',
      // Only the standard Retry-After, set by AuthThrottlerGuard.
      setHeaders: false,
    }),
    JwtModule.registerAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService<Environment, true>) => ({
        // The decoded random bytes are the key, not the base64 text (D-3).
        secret: Buffer.from(
          config.get('JWT_SECRET', { infer: true }),
          'base64',
        ),
        // HS256 only, on both sign and verify: `alg: none` and algorithm
        // switching are rejected (RFC 8725 §3.1). Type, issuer and audience
        // keep other tokens from passing as access tokens (D-68).
        signOptions: {
          algorithm: 'HS256',
          expiresIn: ACCESS_TOKEN_TTL_SECONDS,
          issuer: JWT_ISSUER,
          audience: JWT_AUDIENCE,
          header: { alg: 'HS256', typ: ACCESS_TOKEN_TYPE },
        },
        verifyOptions: {
          algorithms: ['HS256'],
          issuer: JWT_ISSUER,
          audience: JWT_AUDIENCE,
        },
      }),
    }),
  ],
  controllers: [AuthController],
  providers: [
    AuthService,
    RefreshTokenService,
    // Every route of the application requires a token unless @Public().
    { provide: APP_GUARD, useClass: AuthGuard },
    // Then every route needs its declared permission (D-77). Registered
    // second, so it runs after authentication and sees the caller.
    { provide: APP_GUARD, useClass: PermissionsGuard },
  ],
})
export class AuthModule {}
