import { type ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import {
  InjectThrottlerOptions,
  InjectThrottlerStorage,
  type ThrottlerLimitDetail,
  ThrottlerGuard,
  type ThrottlerModuleOptions,
  type ThrottlerOptions,
  type ThrottlerRequest,
  type ThrottlerStorage,
} from '@nestjs/throttler';
import type { Request, Response } from 'express';
import type { AuthenticatedRequest } from '../auth/decorators/auth.decorators.js';
import { SecurityLogService } from './security-log.service.js';

/**
 * The per-user limit, so a stolen token cannot copy all the data quickly:
 * 120 requests a minute, counted by user id across every route that uses
 * this guard, from any address. It runs after the global guards, so the
 * caller is already authenticated.
 */
export const USER_THROTTLER: ThrottlerOptions = {
  name: 'user',
  ttl: 60_000,
  limit: 120,
  getTracker: (req) => (req as AuthenticatedRequest).user.id,
  generateKey: (_context, tracker, name) => `${name}|${tracker}`,
};

/**
 * Applies only the per-user limit; the auth limits belong to
 * `AuthThrottlerGuard`. A blocked request gets the same
 * `429 { "error": "Too many requests" }` with `Retry-After` as the auth
 * routes, and is logged with the user id.
 */
@Injectable()
export class UserThrottlerGuard extends ThrottlerGuard {
  constructor(
    @InjectThrottlerOptions() options: ThrottlerModuleOptions,
    @InjectThrottlerStorage() storage: ThrottlerStorage,
    reflector: Reflector,
    private readonly securityLog: SecurityLogService,
  ) {
    super(options, storage, reflector);
  }

  protected override handleRequest(
    request: ThrottlerRequest,
  ): Promise<boolean> {
    if (request.throttler.name !== USER_THROTTLER.name) {
      return Promise.resolve(true);
    }
    return super.handleRequest(request);
  }

  protected override async throwThrottlingException(
    context: ExecutionContext,
    detail: ThrottlerLimitDetail,
  ): Promise<void> {
    const http = context.switchToHttp();
    const req = http.getRequest<Request & AuthenticatedRequest>();
    http
      .getResponse<Response>()
      .setHeader('Retry-After', String(detail.timeToBlockExpire));
    this.securityLog.log({
      event: 'api.rate_limited',
      actorId: req.user.id,
      targetId: null,
      ip: req.ip ?? null,
      result: 'denied',
    });
    return super.throwThrottlingException(context, detail);
  }
}
