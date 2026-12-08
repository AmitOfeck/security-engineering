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
import { normalizeEmail } from '../../common/email.js';
import { SecurityLogService } from '../../common/security-log.service.js';

const MINUTE = 60_000;

/** The login email as a rate-limit key, or the client address without one. */
function emailOf(req: Request): string | null {
  const email = (req.body as { email?: unknown } | undefined)?.email;
  return typeof email === 'string' && email.length <= 254
    ? normalizeEmail(email)
    : null;
}

/**
 * The three limits of D-63. Each limit has one counter per key across all
 * the routes that use it (the library's default would count per route).
 * The email is read from the raw body, before validation; an invalid one
 * falls back to the client address.
 */
const LIMITS: ThrottlerOptions[] = [
  {
    // Every auth route, per client address.
    name: 'ip',
    ttl: MINUTE,
    limit: 20,
    getTracker: (req) => (req as Request).ip ?? '',
  },
  {
    // Login, per client address and email: stops guessing from one source
    // without letting anyone else lock the account.
    name: 'login-ip-email',
    ttl: 15 * MINUTE,
    limit: 5,
    getTracker: (req) =>
      `${(req as Request).ip ?? ''}|${emailOf(req as Request) ?? ''}`,
  },
  {
    // Login, per email from all addresses: NIST's ceiling of 100 attempts.
    name: 'login-email',
    ttl: 60 * MINUTE,
    limit: 100,
    getTracker: (req) =>
      emailOf(req as Request) ?? `ip:${(req as Request).ip ?? ''}`,
  },
];

export const AUTH_THROTTLERS: ThrottlerOptions[] = LIMITS.map((throttler) => ({
  ...throttler,
  generateKey: (_context, tracker, name) => `${name}|${tracker}`,
}));

/** The two login-only limits, for routes that skip them. */
export const LOGIN_ONLY = { 'login-ip-email': true, 'login-email': true };

/**
 * Rate limiting for the authentication routes. A blocked request gets
 * `429 { "error": "Too many requests" }` with a standard `Retry-After`
 * header, the same for every email, and is logged (D-63, D-70).
 */
@Injectable()
export class AuthThrottlerGuard extends ThrottlerGuard {
  constructor(
    @InjectThrottlerOptions() options: ThrottlerModuleOptions,
    @InjectThrottlerStorage() storage: ThrottlerStorage,
    reflector: Reflector,
    private readonly securityLog: SecurityLogService,
  ) {
    super(options, storage, reflector);
  }

  /** Only the auth limits; other named limits have their own guard. */
  protected override handleRequest(
    request: ThrottlerRequest,
  ): Promise<boolean> {
    if (!AUTH_THROTTLERS.some((t) => t.name === request.throttler.name)) {
      return Promise.resolve(true);
    }
    return super.handleRequest(request);
  }

  protected override async throwThrottlingException(
    context: ExecutionContext,
    detail: ThrottlerLimitDetail,
  ): Promise<void> {
    const http = context.switchToHttp();
    const req = http.getRequest<Request>();
    http
      .getResponse<Response>()
      .setHeader('Retry-After', String(detail.timeToBlockExpire));
    this.securityLog.log({
      event: 'auth.rate_limited',
      actorId: null,
      targetId: null,
      ip: req.ip ?? null,
      result: 'denied',
    });
    return super.throwThrottlingException(context, detail);
  }
}
