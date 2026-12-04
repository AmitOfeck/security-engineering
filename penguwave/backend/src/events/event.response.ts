import type { SecurityEvent as EventResponse } from '../../../shared/types/index.js';
import type { SecurityEvent } from './event.entity.js';

/** Field by field, so a new column can never leak by accident (backend.md). */
export const toEventResponse = (
  event: SecurityEvent,
  tags: string[],
): EventResponse => ({
  id: event.id,
  timestamp: event.timestamp,
  severity: event.severity,
  title: event.title,
  description: event.description,
  assetHostname: event.assetHostname,
  assetIp: event.assetIp,
  sourceIp: event.sourceIp,
  tags,
});
