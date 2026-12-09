import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { RefreshToken } from './refresh-token.entity.js';
import { RefreshTokenService } from './refresh-token.service.js';

/**
 * Owns the refresh_tokens table: sessions as refresh-token families.
 * Shares only RefreshTokenService. It depends on no other
 * module, so both auth (login, refresh, the guard) and users (ending a
 * disabled user's sessions) can import it without a cycle.
 */
@Module({
  imports: [TypeOrmModule.forFeature([RefreshToken])],
  providers: [RefreshTokenService],
  exports: [RefreshTokenService],
})
export class SessionsModule {}
