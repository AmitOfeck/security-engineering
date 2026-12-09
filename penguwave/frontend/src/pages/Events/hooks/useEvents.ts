import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { listEvents, type EventFilters } from "@/pages/Events/api/eventsApi";

/**
 * One page of the events the server lets this user see. The server
 * filters by role; the client never filters. The previous page stays
 * on screen while the next one loads.
 */
export const useEvents = (filters: EventFilters, page: number) => {
  return useQuery({
    queryKey: ["events", "list", { ...filters, page }],
    queryFn: () => listEvents(filters, page),
    placeholderData: keepPreviousData,
  });
};
