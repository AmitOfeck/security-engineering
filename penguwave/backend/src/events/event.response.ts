import type { SecurityEvent, Severity } from './event.entity.js';

/** The contract's event shape. No owner id (D-13). */
export interface EventResponse {
  id: string;
  timestamp: string;
  severity: Severity;
  title: string;
  description: string;
  assetHostname: string;
  assetIp: string;
  sourceIp: string;
  tags: string[];
}

/** `GET /api/events` with `page` or `pageSize` (D-11). */
export interface EventPage {
  items: EventResponse[];
  total: number;
  page: number;
  pageSize: number;
}

/** Field by field, so a new column can never leak by accident (backend.md). */
export function toEventResponse(
  event: SecurityEvent,
  tags: string[],
): EventResponse {
  return {
    id: event.id,
    timestamp: event.timestamp,
    severity: event.severity,
    title: event.title,
    description: event.description,
    assetHostname: event.assetHostname,
    assetIp: event.assetIp,
    sourceIp: event.sourceIp,
    tags,
  };
}
