import {
  type CanActivate,
  type ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService, TokenExpiredError } from '@nestjs/jwt';
import type { Request } from 'express';
import { SecurityLogService } from '../../common/security-log.service.js';
import { UsersService } from '../../users/users.service.js';
import { ACCESS_TOKEN_TYPE } from '../auth.constants.js';
import {
  type AuthenticatedRequest,
  IS_PUBLIC,
} from '../decorators/auth.decorators.js';
import { RefreshTokenService } from '../../sessions/refresh-token.service.js';

/** Every failure gives the same answer, so a client cannot tell which check failed. */
const unauthenticated = () =>
  new UnauthorizedException('Authentication required');

interface AccessClaims {
  sub: string;
  sid: string;
}

/**
 * The global authentication guard (`APP_GUARD`): every route needs a valid
 * access token unless it is marked `@Public()` (deny by default).
 *
 * A token is accepted only if its signature, algorithm, type, issuer,
 * audience and expiry check out (D-3, D-68), its user exists and is active,
 * and its session has not ended (D-64). The user and their role's
 * permissions are loaded from the database on every request, so a disabled
 * account, a changed role or a changed permission takes effect at once
 * (D-82). Controllers receive a plain `AuthenticatedUser` (D-83).
 */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly jwt: JwtService,
    private readonly users: UsersService,
    private readonly refreshTokens: RefreshTokenService,
    private readonly securityLog: SecurityLogService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) {
      return true;
    }
    const request = context.switchToHttp().getRequest<Request>();
    const claims = await this.verify(request);
    const user = await this.users.findById(claims.sub);
    if (
      !user ||
      user.status !== 'active' ||
      !(await this.refreshTokens.isSessionActive(claims.sid))
    ) {
      throw unauthenticated();
    }
    // A plain object with what access decisions need; never the entity,
    // which carries the password hash (D-83).
    (request as AuthenticatedRequest).user = {
      id: user.id,
      email: user.email,
      role: user.role,
      status: user.status,
      permissions: await this.users.permissionsOf(user.role),
    };
    return true;
  }

  private async verify(request: Request): Promise<AccessClaims> {
    const [scheme, token, ...rest] = (
      request.headers.authorization ?? ''
    ).split(' ');
    if (scheme !== 'Bearer' || !token || rest.length > 0) {
      throw unauthenticated();
    }
    try {
      // Pinned algorithm, issuer and audience come from the module options.
      const { header, payload } = await this.jwt.verifyAsync<{
        header: Record<string, unknown>;
        payload: Record<string, unknown>;
      }>(token, { complete: true });
      if (
        header.typ !== ACCESS_TOKEN_TYPE ||
        typeof payload.sub !== 'string' ||
        typeof payload.sid !== 'string' ||
        typeof payload.iat !== 'number' ||
        typeof payload.exp !== 'number'
      ) {
        throw new Error('Access token has the wrong type or claims');
      }
      return { sub: payload.sub, sid: payload.sid };
    } catch (error) {
      // An expired token is routine; anything else may be forgery (D-70).
      if (!(error instanceof TokenExpiredError)) {
        this.securityLog.log({
          event: 'auth.token_rejected',
          actorId: null,
          targetId: null,
          ip: request.ip ?? null,
          result: 'denied',
        });
      }
      throw unauthenticated();
    }
  }
}
