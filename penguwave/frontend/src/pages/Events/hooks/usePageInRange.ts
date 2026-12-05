import { useEffect, useEffectEvent } from "react";

/** The last page for a total, never below 1. */
export const lastPageOf = (total: number, pageSize: number) => Math.max(1, Math.ceil(total / pageSize));

/**
 * A page number from the URL can be valid but past the end, for example
 * `?page=5` when there are 12 events. Once the total is known, such a page
 * is replaced with the last page, without a new history entry, so Back does
 * not return to the empty page (D-141).
 */
export const usePageInRange = (
  page: number,
  result: { total: number; pageSize: number } | undefined,
  setPage: (page: number, options: { replace: boolean }) => void,
) => {
  const lastPage = result ? lastPageOf(result.total, result.pageSize) : undefined;
  const moveTo = useEffectEvent((target: number) => setPage(target, { replace: true }));
  useEffect(() => {
    if (lastPage !== undefined && page > lastPage) moveTo(lastPage);
  }, [page, lastPage]);
};
