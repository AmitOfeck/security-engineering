import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { RefreshToken } from './refresh-token.entity.js';
import { RefreshTokenService } from './refresh-token.service.js';

/**
 * Owns the refresh_tokens table: sessions as refresh-token families (D-3,
 * D-61). Shares only RefreshTokenService (D-91). It depends on no other
 * module, so both auth (login, refresh, the guard) and users (ending a
 * disabled user's sessions) can import it without a cycle.
 */
@Module({
  imports: [TypeOrmModule.forFeature([RefreshToken])],
  providers: [RefreshTokenService],
  exports: [RefreshTokenService],
})
export class SessionsModule {}
