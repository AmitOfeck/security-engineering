import { messageFor } from "@/lib/api/errors";
import { Button } from "@/shared/components/button";
import { ErrorState } from "@/shared/components/error-state";
import { DataTable } from "@/shared/components/data-table";
import { EventFilters } from "@/pages/Events/components/EventFilters";
import { eventColumns } from "@/pages/Events/components/eventColumns";
import { Pagination } from "@/pages/Events/components/Pagination";
import { useEventFilters } from "@/pages/Events/hooks/useEventFilters";
import { useEvents } from "@/pages/Events/hooks/useEvents";
import { EXPORT_LIMIT, useExportEvents } from "@/pages/Events/hooks/useExportEvents";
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

      {events.isError ? (
        <ErrorState message={messageFor(events.error)} onRetry={() => void events.refetch()} />
      ) : (
        <DataTable
          caption="Security events"
          hideCaption
          columns={eventColumns}
          data={items}
          getRowId={(event) => event.id}
          isLoading={events.isPending}
          emptyContent="No events found."
        />
      )}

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
