import type { EventFilters } from "@/pages/Events/api/eventsApi";
import { isSeverity } from "@shared/types";

/** The events list as the URL describes it (D-54). */
export interface EventQuery {
  filters: EventFilters;
  page: number;
}

export const SEARCH_MAX = 200;
export const PAGE_MAX = 10000;
const TAG = /^[a-z0-9-]{1,50}$/;
const PAGE = /^[1-9][0-9]*$/;

/**
 * Reads the query from the URL. The URL is user input, so anything outside
 * the rules is dropped and a long search is cut; the API checks again (D-55).
 */
export const parseEventQuery = (params: URLSearchParams): EventQuery => {
  const filters: EventFilters = {};
  const severity = params.get("severity");
  if (severity && isSeverity(severity)) filters.severity = severity;
  const search = params.get("search")?.slice(0, SEARCH_MAX);
  if (search) filters.search = search;
  const tag = params.get("tag");
  if (tag && TAG.test(tag)) filters.tag = tag;
  const pageText = params.get("page") ?? "";
  const page = PAGE.test(pageText) && Number(pageText) <= PAGE_MAX ? Number(pageText) : 1;
  return { filters, page };
};

/** The URL for a query, in a fixed order, without empty values or page 1. */
export const toSearchParams = ({ filters, page }: EventQuery): URLSearchParams => {
  const params = new URLSearchParams();
  if (filters.severity) params.set("severity", filters.severity);
  if (filters.search) params.set("search", filters.search.slice(0, SEARCH_MAX));
  if (filters.tag) params.set("tag", filters.tag);
  if (page > 1) params.set("page", String(page));
  return params;
};
