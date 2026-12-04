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
 * The caller, as the authentication guard loaded them from the database on
 * this request (D-83). A plain object, not the entity: no password hash
 * reaches controllers, and the permissions are those of the role right now
 * (D-82), never the token's.
 */
export type AuthenticatedUser = Me;

/** A request that passed the authentication guard. */
export interface AuthenticatedRequest extends Request {
  user: AuthenticatedUser;
}

/** The caller of this request; see `AuthenticatedUser`. */
export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): AuthenticatedUser =>
    ctx.switchToHttp().getRequest<AuthenticatedRequest>().user,
);
