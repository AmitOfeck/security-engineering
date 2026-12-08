import {
  createParamDecorator,
  type ExecutionContext,
  SetMetadata,
} from '@nestjs/common';
import type { Request } from 'express';
import type { Me } from '../../../../shared/types/index.js';

export const IS_PUBLIC = 'isPublic';

/**
 * Opts a route (or a whole controller) out of the global authentication
 * guard. Every other route requires a valid access token (deny by default).
 */
export const Public = () => SetMetadata(IS_PUBLIC, true);

/**
 * The caller (D-83). A plain object, not the entity: no password hash
 * reaches controllers. On most routes it comes from the access token, so
 * it can be up to 15 minutes old (D-150). On routes that need a
 * fresh-check permission, the permissions guard replaces it with the user
 * as the database has them now.
 */
export type AuthenticatedUser = Me;

/** A request that passed the authentication guard. */
export interface AuthenticatedRequest extends Request {
  user: AuthenticatedUser;
  /** The session (refresh-token family) the access token belongs to (D-64). */
  sessionId: string;
}

/** The caller of this request; see `AuthenticatedUser`. */
export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): AuthenticatedUser =>
    ctx.switchToHttp().getRequest<AuthenticatedRequest>().user,
);
