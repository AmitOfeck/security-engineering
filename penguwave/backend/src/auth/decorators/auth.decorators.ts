import {
  createParamDecorator,
  type ExecutionContext,
  SetMetadata,
} from '@nestjs/common';
import type { Request } from 'express';
import type { User } from '../../users/user.entity.js';

export const IS_PUBLIC = 'isPublic';

/**
 * Opts a route (or a whole controller) out of the global authentication
 * guard. Every other route requires a valid access token (deny by default).
 */
export const Public = () => SetMetadata(IS_PUBLIC, true);

/** A request that passed the authentication guard. */
export interface AuthenticatedRequest extends Request {
  user: User;
}

/**
 * The user loaded from the database by the authentication guard on this
 * request. Never the token's payload, so role and status are always current.
 */
export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): User =>
    ctx.switchToHttp().getRequest<AuthenticatedRequest>().user,
);
