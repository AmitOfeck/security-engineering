import { messageFor } from "../../api/errors";
import { Button } from "../../components/ui/Button";
import { EmptyState } from "../../components/ui/EmptyState";
import { ErrorState } from "../../components/ui/ErrorState";
import { LoadingState } from "../../components/ui/LoadingState";
import { EventFilters } from "./components/EventFilters";
import { EventsTable } from "./components/EventsTable";
import { Pagination } from "./components/Pagination";
import { useEventFilters } from "./hooks/useEventFilters";
import { useEvents } from "./hooks/useEvents";
import { EXPORT_LIMIT, useExportEvents } from "./hooks/useExportEvents";
import styles from "./EventsPage.module.css";

export default function EventsPage() {
  const { filters, page, setFilters, setPage, searchText, setSearchText } = useEventFilters();

  const events = useEvents(filters, page);
  const items = events.data?.items ?? [];
  const exportFile = useExportEvents(filters);

  return (
    <div>
      <h1 className={styles.title}>Security Events</h1>

      <EventFilters
        filters={filters}
        searchText={searchText}
        onSearchTextChange={setSearchText}
        onSeverityChange={(severity) => setFilters({ severity })}
        onClearTag={() => setFilters({ tag: undefined })}
      />

      {filters.search && events.data && !events.isPlaceholderData && (
        <p>
          Showing results for: <strong>{filters.search}</strong> ({events.data.total} events)
        </p>
      )}

      {events.isPending && <LoadingState />}
      {events.isError && <ErrorState message={messageFor(events.error)} onRetry={() => void events.refetch()} />}

      <EventsTable events={items} />

      {events.isSuccess && items.length === 0 && <EmptyState>No events found.</EmptyState>}

      {events.data && (
        <Pagination page={page} total={events.data.total} pageSize={events.data.pageSize} onPageChange={setPage} />
      )}

      <div className={styles.actions}>
        <Button size="sm" disabled={exportFile.isPending} onClick={() => exportFile.mutate()}>
          Export Events (JSON)
        </Button>
        {events.data && events.data.total > EXPORT_LIMIT && (
          <p className={styles.note}>
            The file holds the newest {EXPORT_LIMIT} of the {events.data.total} matching events.
          </p>
        )}
        {exportFile.isError && <ErrorState message={messageFor(exportFile.error)} />}
      </div>
    </div>
  );
}
