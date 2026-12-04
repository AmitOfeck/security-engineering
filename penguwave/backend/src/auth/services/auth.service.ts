import { Injectable, type OnModuleInit } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import type { Repository } from 'typeorm';
import { SecurityLogService } from '../../common/security-log.service.js';
import { User } from '../../users/user.entity.js';
import { createDummyHash, verifyPassword } from './password.js';
import {
  type IssuedRefreshToken,
  RefreshTokenService,
} from './refresh-token.service.js';

/** What a successful login or refresh hands back to the controller. */
export interface SessionTokens {
  accessToken: string;
  refreshToken: IssuedRefreshToken;
  user: User;
}

/**
 * Login, refresh and logout. Every failure looks the same from outside;
 * the reason goes only to the security log, never to the client (D-15).
 */
@Injectable()
export class AuthService implements OnModuleInit {
  private dummyHash = '';

  constructor(
    @InjectRepository(User) private readonly users: Repository<User>,
    private readonly refreshTokens: RefreshTokenService,
    private readonly jwt: JwtService,
    private readonly securityLog: SecurityLogService,
  ) {}

  async onModuleInit(): Promise<void> {
    this.dummyHash = await createDummyHash();
  }

  /**
   * Returns the new session, or null for a wrong email, a wrong password or
   * a disabled user. All three run one full password verification first,
   * so neither the answer nor its timing reveals which case it was.
   */
  async login(
    email: string,
    password: string,
    ip: string | null,
  ): Promise<SessionTokens | null> {
    const user = await this.users.findOneBy({ email: email.toLowerCase() });
    const valid = await verifyPassword(
      user?.passwordHash ?? this.dummyHash,
      password,
    );
    if (!user || !valid || user.status !== 'active') {
      this.securityLog.log({
        event: 'auth.login',
        actorId: user?.id ?? null,
        targetId: null,
        ip,
        result: 'failure',
      });
      return null;
    }
    await this.refreshTokens.deleteExpiredSessions();
    const refreshToken = await this.refreshTokens.startSession(user.id);
    this.securityLog.log({
      event: 'auth.login',
      actorId: user.id,
      targetId: null,
      ip,
      result: 'success',
    });
    return this.tokensFor(user, refreshToken);
  }

  /**
   * Rotates the refresh token. Returns null when the token is missing,
   * unknown, expired or reused, or the user is gone or disabled. Reuse
   * revokes the session and is logged (D-3, D-21); a normal refresh is not
   * logged (D-70).
   */
  async refresh(
    token: string,
    ip: string | null,
  ): Promise<SessionTokens | null> {
    const result = await this.refreshTokens.rotate(token);
    if (result.status === 'reused') {
      this.securityLog.log({
        event: 'auth.refresh_reuse',
        actorId: result.userId,
        targetId: null,
        ip,
        result: 'failure',
      });
      return null;
    }
    if (result.status === 'invalid') {
      return null;
    }
    const user = await this.users.findOneBy({ id: result.userId });
    if (!user || user.status !== 'active') {
      await this.refreshTokens.revokeFamily(result.familyId);
      return null;
    }
    return this.tokensFor(user, result);
  }

  /** Ends the session the refresh token belongs to, if there is one. */
  async logout(token: string | undefined, ip: string | null): Promise<void> {
    const session = token ? await this.refreshTokens.findSession(token) : null;
    if (!session) {
      return;
    }
    await this.refreshTokens.revokeFamily(session.familyId);
    this.securityLog.log({
      event: 'auth.logout',
      actorId: session.userId,
      targetId: null,
      ip,
      result: 'success',
    });
  }

  private async tokensFor(
    user: User,
    refreshToken: IssuedRefreshToken,
  ): Promise<SessionTokens> {
    // Identifiers only: role and status are read from the database on
    // every request (D-3, D-68). `sid` ties the token to its session (D-64).
    const accessToken = await this.jwt.signAsync({
      sub: user.id,
      sid: refreshToken.familyId,
    });
    return { accessToken, refreshToken, user };
  }
}
