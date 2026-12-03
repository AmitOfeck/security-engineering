import { Controller, Get } from '@nestjs/common';

/**
 * Public liveness check (D-25). Returns a fixed body with no version,
 * database or environment details. When the authentication guard arrives
 * (spec 2), this route is explicitly marked public.
 */
@Controller('health')
export class HealthController {
  @Get()
  check(): { status: 'ok' } {
    return { status: 'ok' };
  }
}
