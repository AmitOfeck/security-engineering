import type { ReactNode } from "react";
import type { UseQueryResult } from "@tanstack/react-query";
import { isApiError, messageFor } from "@/lib/api/errors";
import { ErrorState } from "@/shared/components/error-state";
import { LoadingState } from "@/shared/components/loading-state";

export interface QueryBoundaryProps<T> {
  query: UseQueryResult<T>;
  /** On a 404: this fixed text, without Retry, so "missing" and "not yours" look the same (D-5). */
  notFoundMessage?: string;
  children: (data: T) => ReactNode;
}

/**
 * Renders a page query's state (D-125): loading, the mapped error with Retry
 * (D-112), or the children with the data.
 */
export const QueryBoundary = <T,>({ query, notFoundMessage, children }: QueryBoundaryProps<T>) => {
  if (query.isPending) {
    return <LoadingState />;
  }
  if (query.isError) {
    if (notFoundMessage && isApiError(query.error, 404)) {
      return <ErrorState message={notFoundMessage} />;
    }
    return <ErrorState message={messageFor(query.error)} onRetry={() => void query.refetch()} />;
  }
  return <>{children(query.data)}</>;
};
