import {
  type CanActivate,
  type ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { SecurityLogService } from '../../common/security-log.service.js';
import { FRESH_CHECK_PERMISSIONS } from '../auth.constants.js';
import { AuthService } from '../services/auth.service.js';
import {
  type AuthenticatedRequest,
  IS_PUBLIC,
} from '../decorators/auth.decorators.js';
import {
  AuthenticatedOnly,
  RequiredPermissions,
} from '../decorators/permissions.decorators.js';

/**
 * The global authorization guard (`APP_GUARD`, registered after `AuthGuard`,
 * so the caller is already known). Deny by default (D-77):
 * - `@Public()` routes pass (authentication already let them through);
 * - `@RequirePermissions(...)` passes if the caller holds one of them;
 * - `@Authenticated()` passes any signed-in user;
 * - anything else, including a route nobody marked, gets 403 and is logged.
 * Required permissions win over `@Authenticated()` wherever they are set,
 * so a mix of markers never opens a route.
 *
 * A route that needs a fresh-check permission (`users:manage`) is checked
 * against the database, not the token (D-150): a gone or disabled user, or
 * an ended session, gets 401; a role that no longer has the permission
 * gets 403. Everywhere else the token's permissions are used.
 */
@Injectable()
export class PermissionsGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly securityLog: SecurityLogService,
    private readonly auth: AuthService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const targets = [context.getHandler(), context.getClass()];
    if (this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, targets)) {
      return true;
    }
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const required = this.reflector.getAllAndOverride(
      RequiredPermissions,
      targets,
    );
    if (required) {
      if (required.some((p) => FRESH_CHECK_PERMISSIONS.includes(p))) {
        const current = await this.auth.currentUser(
          request.user.id,
          request.sessionId,
        );
        if (!current) {
          throw new UnauthorizedException('Authentication required');
        }
        request.user = current;
      }
      if (required.some((p) => request.user.permissions.includes(p))) {
        return true;
      }
    } else if (this.reflector.getAllAndOverride(AuthenticatedOnly, targets)) {
      return true;
    }
    this.securityLog.log({
      event: 'access.denied',
      actorId: request.user.id,
      // The route template comes from our code, not from the request.
      targetId: `${request.method} ${routePath(request)}`,
      ip: request.ip ?? null,
      result: 'denied',
    });
    throw new ForbiddenException('Forbidden');
  }
}

function routePath(request: AuthenticatedRequest): string {
  const route = (request as { route?: { path?: unknown } }).route;
  return typeof route?.path === 'string' ? route.path : 'unknown route';
}
