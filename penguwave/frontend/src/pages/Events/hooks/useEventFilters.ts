import { useEffect, useEffectEvent, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import type { EventFilters } from "@/pages/Events/api/eventsApi";
import { parseEventQuery, toSearchParams } from "./eventQuery";

export const SEARCH_DEBOUNCE_MS = 300;

/**
 * The event filters and page, kept in the URL so a reload, a shared link
 * and Back all restore them (D-54). Invalid values are removed from the URL
 * at once. Changing a filter goes back to page 1. Each filter change is a
 * history entry, except typing in the search box, which is debounced and
 * replaces the entry.
 */
export const useEventFilters = () => {
  const [params, setParams] = useSearchParams();
  const query = useMemo(() => parseEventQuery(params), [params]);
  const canonical = toSearchParams(query).toString();

  useEffect(() => {
    if (canonical !== params.toString()) {
      setParams(canonical, { replace: true });
    }
  }, [canonical, params, setParams]);

  const setFilters = (changes: Partial<EventFilters>, options: { replace?: boolean } = {}) => {
    setParams(toSearchParams({ filters: { ...query.filters, ...changes }, page: 1 }), options);
  };

  const setPage = (page: number, options: { replace?: boolean } = {}) => {
    setParams(toSearchParams({ ...query, page }), options);
  };

  // The search box shows what is typed at once; the URL follows after a pause.
  const urlSearch = query.filters.search ?? "";
  const [searchText, setSearchText] = useState(urlSearch);
  const [syncedSearch, setSyncedSearch] = useState(urlSearch);
  if (urlSearch !== syncedSearch) {
    // The URL changed (Back, a link, or the debounced write): show it.
    setSyncedSearch(urlSearch);
    setSearchText(urlSearch);
  }
  const commitSearch = useEffectEvent((text: string) => setFilters({ search: text }, { replace: true }));
  useEffect(() => {
    if (searchText === syncedSearch) return;
    const timer = setTimeout(() => commitSearch(searchText), SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [searchText, syncedSearch]);

  return { filters: query.filters, page: query.page, setFilters, setPage, searchText, setSearchText };
};
