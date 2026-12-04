import { Global, Injectable, Logger, Module } from '@nestjs/common';
import type { Role, UserStatus } from '../../../shared/types/index.js';

/** The security events of D-21. A fixed list, so free text cannot slip in. */
export type SecurityEventName =
  | 'auth.login'
  | 'auth.refresh_reuse'
  | 'auth.logout'
  | 'auth.rate_limited'
  | 'auth.token_rejected'
  | 'access.denied'
  | 'events.not_found'
  | 'api.rate_limited'
  | 'user.create'
  | 'user.update'
  | 'user.delete';

/**
 * The only fields a security log entry may carry (D-21). There is no field
 * for passwords, tokens, cookies, headers or request bodies, so they cannot
 * be logged through this service by mistake.
 */
export interface SecurityEvent {
  event: SecurityEventName;
  actorId: string | null;
  targetId: string | null;
  ip: string | null;
  result: 'success' | 'failure' | 'denied';
  /**
   * What an admin action changed: the new values only, of fields that are
   * never secret (D-97). Typed, so no free text, password or email fits.
   */
  changes?: { role?: Role; status?: UserStatus };
}

/**
 * Writes one JSON line per security event through the application's JSON
 * logger (D-30). Values stay JSON fields and are never concatenated into a
 * message string, so attacker-controlled text cannot forge log lines.
 */
@Injectable()
export class SecurityLogService {
  private readonly logger = new Logger('Security');

  log(entry: SecurityEvent): void {
    this.logger.log({ time: new Date().toISOString(), ...entry });
  }
}

@Global()
@Module({
  providers: [SecurityLogService],
  exports: [SecurityLogService],
})
export class SecurityLogModule {}
