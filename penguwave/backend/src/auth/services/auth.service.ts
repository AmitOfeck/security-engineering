import { Injectable, type OnModuleInit } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { SecurityLogService } from '../../common/security-log.service.js';
import type { User } from '../../users/user.entity.js';
import type { AuthenticatedUser } from '../decorators/auth.decorators.js';
import { UsersService } from '../../users/users.service.js';
import { createDummyHash, verifyPassword } from '../../common/password.js';
import {
  type IssuedRefreshToken,
  RefreshTokenService,
} from '../../sessions/refresh-token.service.js';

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
    private readonly users: UsersService,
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
    const user = await this.users.findByEmail(email);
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
    const user = await this.users.findById(result.userId);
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

  /**
   * The caller as the database has them now, or null if the user is gone or
   * disabled, or the session has ended. Used only for fresh-check routes
   * (D-150); every other route trusts the access token.
   */
  async currentUser(
    userId: string,
    sessionId: string,
  ): Promise<AuthenticatedUser | null> {
    const user = await this.users.findById(userId);
    if (
      !user ||
      user.status !== 'active' ||
      !(await this.refreshTokens.isSessionActive(sessionId))
    ) {
      return null;
    }
    return {
      id: user.id,
      email: user.email,
      role: user.role,
      status: user.status,
      permissions: await this.users.permissionsOf(user.role),
    };
  }

  private async tokensFor(
    user: User,
    refreshToken: IssuedRefreshToken,
  ): Promise<SessionTokens> {
    // The token carries what the guard needs, so it can accept a request
    // without the database (D-150). Login and refresh already checked that
    // the user is active; the permissions are those of the role right now.
    // `sid` ties the token to its session for fresh-check routes (D-64).
    const accessToken = await this.jwt.signAsync({
      sub: user.id,
      sid: refreshToken.familyId,
      email: user.email,
      role: user.role,
      perms: await this.users.permissionsOf(user.role),
    });
    return { accessToken, refreshToken, user };
  }
}
