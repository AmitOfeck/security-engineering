import { useQuery } from "@tanstack/react-query";
import { getEvent } from "@/pages/Events/api/eventsApi";

/** One event, as the server returns it for this user (K30, D-5). */
export const useEvent = (id: string) => {
  return useQuery({
    queryKey: ["events", "detail", id],
    queryFn: () => getEvent(id),
  });
};
