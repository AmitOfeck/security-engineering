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
import {
  isPermission,
  isRole,
  type Permission,
  type Role,
} from '../../../../shared/types/index.js';
import { ACCESS_TOKEN_TYPE } from '../auth.constants.js';
import {
  type AuthenticatedRequest,
  IS_PUBLIC,
} from '../decorators/auth.decorators.js';

/** Every failure gives the same answer, so a client cannot tell which check failed. */
const unauthenticated = () =>
  new UnauthorizedException('Authentication required');

interface AccessClaims {
  sub: string;
  sid: string;
  email: string;
  role: Role;
  perms: Permission[];
}

/**
 * The global authentication guard (`APP_GUARD`): every route needs a valid
 * access token unless it is marked `@Public()` (deny by default).
 *
 * A token is accepted if its signature, algorithm, type, issuer, audience
 * and expiry check out (D-3, D-68). Nothing is read from the database: the
 * caller comes from the token's claims, set at login or refresh (D-150).
 * Routes that need a fresh-check permission are checked against the
 * database again by the permissions guard. Controllers receive a plain
 * `AuthenticatedUser` (D-83).
 */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly jwt: JwtService,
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
    const authenticated = request as AuthenticatedRequest;
    // Tokens are issued only to active users (login and refresh check it).
    authenticated.user = {
      id: claims.sub,
      email: claims.email,
      role: claims.role,
      status: 'active',
      permissions: claims.perms,
    };
    authenticated.sessionId = claims.sid;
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
      const { sub, sid, email, role, perms } = payload;
      if (
        header.typ !== ACCESS_TOKEN_TYPE ||
        typeof sub !== 'string' ||
        typeof sid !== 'string' ||
        typeof email !== 'string' ||
        typeof role !== 'string' ||
        !isRole(role) ||
        !Array.isArray(perms) ||
        typeof payload.iat !== 'number' ||
        typeof payload.exp !== 'number'
      ) {
        throw new Error('Access token has the wrong type or claims');
      }
      // Unknown strings grant nothing, as in the table (D-82).
      const permissions = perms.filter(
        (p): p is Permission => typeof p === 'string' && isPermission(p),
      );
      return { sub, sid, email, role, perms: permissions };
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
