import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import {
  Brackets,
  In,
  type Repository,
  type SelectQueryBuilder,
} from 'typeorm';
import type { AuthenticatedUser } from '../auth/decorators/auth.decorators.js';
import { SecurityLogService } from '../common/security-log.service.js';
import { EventTag } from './event-tag.entity.js';
import { SecurityEvent } from './event.entity.js';
import { eventScope } from './event-scope.js';
import type {
  EventPage,
  SecurityEvent as EventResponse,
} from '../../../shared/types/index.js';
import { toEventResponse } from './event.response.js';
import type { ListEventsQuery } from './list-events.query.js';

/** Most events in a plain-array response (D-78), equal to the largest page. */
export const PLAIN_LIST_LIMIT = 100;
export const DEFAULT_PAGE_SIZE = 20;

/**
 * A LIKE pattern that matches `text` literally anywhere: `\`, `%` and `_`
 * lose their wildcard meaning (D-85). Used with an explicit `ESCAPE '\'`,
 * because SQLite has no default escape character and Postgres has one.
 */
export function containsPattern(text: string): string {
  return `%${text.replace(/[\\%_]/g, '\\$&')}%`;
}

/**
 * Reads events for one caller. Every query starts from `scoped()`, which
 * puts the caller's scope into the SQL (D-84): the list, its total and the
 * lookup by id cannot see more than the caller may, and tags are loaded only
 * for events that came out of the scoped query.
 */
@Injectable()
export class EventsService {
  constructor(
    @InjectRepository(SecurityEvent)
    private readonly events: Repository<SecurityEvent>,
    @InjectRepository(EventTag)
    private readonly tags: Repository<EventTag>,
    private readonly securityLog: SecurityLogService,
  ) {}

  /** A plain array (at most 100), or a page when `page` or `pageSize` is set. */
  async list(
    user: AuthenticatedUser,
    query: ListEventsQuery,
  ): Promise<EventResponse[] | EventPage> {
    const filtered = this.scoped(user);
    if (query.severity) {
      filtered.andWhere('e.severity = :severity', {
        severity: query.severity,
      });
    }
    if (query.search !== undefined) {
      // Bound parameter only; LOWER on both sides ignores ASCII case on both databases.
      filtered.andWhere(
        new Brackets((qb) => {
          for (const column of [
            'e.title',
            'e.description',
            'e.assetHostname',
          ]) {
            qb.orWhere(`LOWER(${column}) LIKE LOWER(:search) ESCAPE '\\'`);
          }
        }),
        { search: containsPattern(query.search) },
      );
    }
    if (query.tag) {
      // EXISTS, not a join: one row per event, so paging and total stay right (D-29).
      filtered.andWhere(
        (qb) =>
          `EXISTS ${qb
            .subQuery()
            .select('1')
            .from(EventTag, 't')
            .where('t.eventId = e.id')
            .andWhere('t.tag = :tag')
            .getQuery()}`,
        { tag: query.tag },
      );
    }
    // Newest first; the id breaks ties so pages never overlap (D-87).
    filtered.orderBy('e.timestamp', 'DESC').addOrderBy('e.id', 'ASC');

    if (query.page === undefined && query.pageSize === undefined) {
      return this.withTags(await filtered.limit(PLAIN_LIST_LIMIT).getMany());
    }
    const page = Number(query.page ?? 1);
    const pageSize = Number(query.pageSize ?? DEFAULT_PAGE_SIZE);
    const total = await filtered.getCount();
    const rows = await filtered
      .offset((page - 1) * pageSize)
      .limit(pageSize)
      .getMany();
    return { items: await this.withTags(rows), total, page, pageSize };
  }

  /**
   * One event, if the caller may see it. A missing event and someone else's
   * event give the same 404 (D-5), and both are logged the same way, so the
   * log shows probing without a second, unscoped read (D-79).
   */
  async findOne(
    user: AuthenticatedUser,
    id: string,
    ip: string | null,
  ): Promise<EventResponse> {
    const event = await this.scoped(user)
      .andWhere('e.id = :id', { id })
      .getOne();
    if (!event) {
      this.securityLog.log({
        event: 'events.not_found',
        actorId: user.id,
        targetId: id,
        ip,
        result: 'denied',
      });
      throw new NotFoundException('Event not found');
    }
    const [response] = await this.withTags([event]);
    return response;
  }

  /** The starting point of every read: the caller's scope as SQL (D-84). */
  private scoped(user: AuthenticatedUser): SelectQueryBuilder<SecurityEvent> {
    const query = this.events.createQueryBuilder('e');
    const scope = eventScope(user);
    if (scope.kind === 'own') {
      query.where('e.userId = :ownerId', { ownerId: scope.userId });
    } else if (scope.kind === 'none') {
      // Defense in depth: the permissions guard already refuses such callers.
      query.where('1 = 0');
    }
    return query;
  }

  /** Tags for events already in scope, in one query, sorted (D-29, D-87). */
  private async withTags(events: SecurityEvent[]): Promise<EventResponse[]> {
    const ids = events.map((event) => event.id);
    const rows =
      ids.length > 0
        ? await this.tags.find({
            where: { eventId: In(ids) },
            order: { tag: 'ASC' },
          })
        : [];
    const byEvent = new Map<string, string[]>();
    for (const row of rows) {
      byEvent.set(row.eventId, [...(byEvent.get(row.eventId) ?? []), row.tag]);
    }
    return events.map((event) =>
      toEventResponse(event, byEvent.get(event.id) ?? []),
    );
  }
}
