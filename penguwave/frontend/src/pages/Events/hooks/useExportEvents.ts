import { useMutation } from "@tanstack/react-query";
import { exportEvents, type EventFilters } from "@/pages/Events/api/eventsApi";
import { downloadJson } from "@/shared/utils/downloadJson";

export const EXPORT_FILENAME = "penguwave_events_export.json";
/** The server returns at most this many events as a plain array (D-78). */
export const EXPORT_LIMIT = 100;

/**
 * Downloads every event that matches the current filters, not only the
 * page on screen (F5, D-110). The server decides what the user may see.
 * A mutation, because it runs on a click and its result is not cached.
 */
export const useExportEvents = (filters: EventFilters) => {
  return useMutation({
    mutationFn: () => exportEvents(filters),
    onSuccess: (events) => downloadJson(events, EXPORT_FILENAME),
  });
};
