import { request } from "@/lib/api/client";
import type { EventPage, SecurityEvent, Severity } from "@shared/types";

/** Filters the events API accepts (D-11, D-29, D-86). Empty values are never sent. */
export interface EventFilters {
  severity?: Severity;
  search?: string;
  tag?: string;
}

export const PAGE_SIZE = 20;

const filterParams = (filters: EventFilters): URLSearchParams => {
  const params = new URLSearchParams();
  if (filters.severity) params.set("severity", filters.severity);
  if (filters.search) params.set("search", filters.search);
  if (filters.tag) params.set("tag", filters.tag);
  return params;
};

/** One page of the visible events, newest first (D-11, D-87). */
export const listEvents = (filters: EventFilters, page: number, pageSize = PAGE_SIZE): Promise<EventPage> => {
  const params = filterParams(filters);
  params.set("page", String(page));
  params.set("pageSize", String(pageSize));
  return request<EventPage>(`/events?${params.toString()}`);
};

/** Every visible event that matches, as a plain array capped at 100 by the server (D-78, D-110). */
export const exportEvents = (filters: EventFilters): Promise<SecurityEvent[]> => {
  const query = filterParams(filters).toString();
  return request<SecurityEvent[]>(query ? `/events?${query}` : "/events");
};

/** One event; 404 when it is missing or not visible (D-5). */
export const getEvent = (id: string): Promise<SecurityEvent> => {
  return request<SecurityEvent>(`/events/${encodeURIComponent(id)}`);
};
