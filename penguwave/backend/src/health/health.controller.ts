import { Controller, Get } from '@nestjs/common';
import { Public } from '../auth/decorators/auth.decorators.js';

/**
 * Public liveness check (D-25). Returns a fixed body with no version,
 * database or environment details. Explicitly public: the only route
 * outside the auth controller that needs no token.
 */
@Public()
@Controller('health')
export class HealthController {
  @Get()
  check(): { status: 'ok' } {
    return { status: 'ok' };
  }
}
