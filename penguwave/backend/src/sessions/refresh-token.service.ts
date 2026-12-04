import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, LessThanOrEqual, MoreThan, Repository } from 'typeorm';
import { SESSION_ABSOLUTE_MS, SESSION_IDLE_MS } from './sessions.constants.js';
import { RefreshToken } from './refresh-token.entity.js';

/** A refresh token handed to the client, and what it belongs to. */
export interface IssuedRefreshToken {
  /** The plain value. Goes only into the cookie; never stored or logged. */
  token: string;
  userId: string;
  familyId: string;
  expiresAt: Date;
}

export type RotationResult =
  | ({ status: 'rotated' } & IssuedRefreshToken)
  /** Unknown, malformed or expired. Nothing else happens. */
  | { status: 'invalid' }
  /** An already rotated token was presented: the session is now revoked. */
  | { status: 'reused'; userId: string; familyId: string };

/** 32 random bytes, base64url: always 43 characters. */
const TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;

/** Only this hash is stored; the plain token exists only in the cookie (D-3). */
function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

/**
 * Sessions as refresh-token families (D-3, D-61). One family per login;
 * every refresh rotates the token; presenting a rotated token is treated as
 * theft and ends the whole session. The server never relaxes this: clients
 * coordinate concurrent refreshes themselves (D-62).
 */
@Injectable()
export class RefreshTokenService {
  constructor(
    @InjectRepository(RefreshToken)
    private readonly tokens: Repository<RefreshToken>,
  ) {}

  /** Starts a new session for a user who has just logged in. */
  async startSession(userId: string): Promise<IssuedRefreshToken> {
    const now = Date.now();
    return this.issue({
      userId,
      familyId: randomUUID(),
      sessionExpiresAt: new Date(now + SESSION_ABSOLUTE_MS).toISOString(),
    });
  }

  /**
   * Exchanges a refresh token for its successor. The old token is revoked
   * with one conditional update (`WHERE revokedAt IS NULL`), which is atomic
   * on SQLite and Postgres alike: of two requests carrying the same token
   * exactly one can win, and the other is treated as reuse. No transaction
   * is needed for that, and SQLite's single connection cannot run two at
   * once. If inserting the successor fails, the session simply ends.
   */
  async rotate(token: string): Promise<RotationResult> {
    if (!TOKEN_PATTERN.test(token)) {
      return { status: 'invalid' };
    }
    const current = await this.tokens.findOneBy({
      tokenHash: hashToken(token),
    });
    if (!current) {
      return { status: 'invalid' };
    }
    const reused = {
      status: 'reused',
      userId: current.userId,
      familyId: current.familyId,
    } as const;
    if (current.revokedAt !== null) {
      await this.revokeFamily(current.familyId);
      return reused;
    }
    const now = new Date().toISOString();
    if (current.expiresAt <= now || current.sessionExpiresAt <= now) {
      return { status: 'invalid' };
    }
    const { affected } = await this.tokens.update(
      { id: current.id, revokedAt: IsNull() },
      { revokedAt: now },
    );
    if (affected !== 1) {
      // Another request rotated this token first: it was used twice.
      await this.revokeFamily(current.familyId);
      return reused;
    }
    return { status: 'rotated', ...(await this.issue(current)) };
  }

  /** The session a token belongs to, in any state; used by logout. */
  async findSession(
    token: string,
  ): Promise<{ userId: string; familyId: string } | null> {
    if (!TOKEN_PATTERN.test(token)) {
      return null;
    }
    const found = await this.tokens.findOne({
      select: { userId: true, familyId: true },
      where: { tokenHash: hashToken(token) },
    });
    return found ? { userId: found.userId, familyId: found.familyId } : null;
  }

  /** Ends a session: no token of the family can be used again. */
  async revokeFamily(familyId: string): Promise<void> {
    await this.tokens.update(
      { familyId, revokedAt: IsNull() },
      { revokedAt: new Date().toISOString() },
    );
  }

  /**
   * Ends every session of a user (D-93): used when the user is disabled, so
   * re-enabling the account never brings an old session or a stolen token
   * back. Revoked tokens are kept, as for logout, so reuse is still seen.
   */
  async revokeAllForUser(userId: string): Promise<void> {
    await this.tokens.update(
      { userId, revokedAt: IsNull() },
      { revokedAt: new Date().toISOString() },
    );
  }

  /**
   * Whether an access token's session may still be used (D-64): not
   * revoked by logout or reuse detection, and before its absolute end.
   */
  async isSessionActive(familyId: string): Promise<boolean> {
    return this.tokens.existsBy({
      familyId,
      revokedAt: IsNull(),
      sessionExpiresAt: MoreThan(new Date().toISOString()),
    });
  }

  /**
   * Deletes the tokens of sessions past their absolute end (D-71). Revoked
   * tokens of live sessions stay: reuse detection needs them.
   */
  async deleteExpiredSessions(): Promise<void> {
    await this.tokens.delete({
      sessionExpiresAt: LessThanOrEqual(new Date().toISOString()),
    });
  }

  private async issue(
    session: Pick<RefreshToken, 'userId' | 'familyId' | 'sessionExpiresAt'>,
  ): Promise<IssuedRefreshToken> {
    const now = Date.now();
    const expiresAt = new Date(
      Math.min(
        now + SESSION_IDLE_MS,
        new Date(session.sessionExpiresAt).getTime(),
      ),
    );
    const token = randomBytes(32).toString('base64url');
    await this.tokens.insert({
      id: randomUUID(),
      userId: session.userId,
      familyId: session.familyId,
      tokenHash: hashToken(token),
      expiresAt: expiresAt.toISOString(),
      sessionExpiresAt: session.sessionExpiresAt,
      revokedAt: null,
      createdAt: new Date(now).toISOString(),
    });
    return {
      token,
      userId: session.userId,
      familyId: session.familyId,
      expiresAt,
    };
  }
}
