import { Reflector } from '@nestjs/core';
import type { Permission } from '../../../../shared/types/index.js';

/** Metadata read by `PermissionsGuard`; use the wrappers below on routes. */
export const RequiredPermissions = Reflector.createDecorator<Permission[]>();
export const AuthenticatedOnly = Reflector.createDecorator<true>();

/**
 * The route needs at least one of these permissions. Code checks
 * permissions, never role names.
 */
export const RequirePermissions = (...permissions: Permission[]) =>
  RequiredPermissions(permissions);

/**
 * Any signed-in user may call the route, whatever their permissions. Every
 * non-public route needs this or `@RequirePermissions(...)`; a route with
 * neither is refused.
 */
export const Authenticated = () => AuthenticatedOnly(true);
