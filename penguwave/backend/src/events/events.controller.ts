import { Controller, Get, Ip, Param, Query, UseGuards } from '@nestjs/common';
import {
  type AuthenticatedUser,
  CurrentUser,
} from '../auth/decorators/auth.decorators.js';
import { UserThrottlerGuard } from '../common/user-throttler.guard.js';
import { RequirePermissions } from '../auth/decorators/permissions.decorators.js';
import { EventIdParam } from './event-id.param.js';
import type {
  EventPage,
  SecurityEvent as EventResponse,
} from '../../../shared/types/index.js';
import { EventsService } from './events.service.js';
import { ListEventsQuery } from './list-events.query.js';

/**
 * Read-only events API. Who may call it is decided by the permissions guard
 * (D-77); which events they see is decided by the scope in the service (D-84).
 * Each user gets 120 requests a minute here (D-80).
 */
@RequirePermissions('events:read:all', 'events:read:own')
@UseGuards(UserThrottlerGuard)
@Controller('events')
export class EventsController {
  constructor(private readonly events: EventsService) {}

  @Get()
  list(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: ListEventsQuery,
  ): Promise<EventResponse[] | EventPage> {
    return this.events.list(user, query);
  }

  @Get(':id')
  findOne(
    @CurrentUser() user: AuthenticatedUser,
    @Param() params: EventIdParam,
    @Ip() ip: string,
  ): Promise<EventResponse> {
    return this.events.findOne(user, params.id, ip);
  }
}
