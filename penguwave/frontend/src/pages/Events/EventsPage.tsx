import { messageFor } from "@/lib/api/errors";
import shared from "@/shared/components/shared.module.css";
import { cx } from "@/shared/utils/cx";
import { Button } from "@/shared/components/button";
import { ErrorState } from "@/shared/components/error-state";
import { DataTable } from "@/shared/components/data-table";
import { PageHeader } from "@/shared/components/page-header";
import { QueryBoundary } from "@/shared/components/query-boundary";
import { EventFilters } from "@/pages/Events/components/EventFilters";
import { eventColumns } from "@/pages/Events/components/eventColumns";
import { Pagination } from "@/shared/components/pagination";
import { useEventFilters } from "@/pages/Events/hooks/useEventFilters";
import { useEvents } from "@/pages/Events/hooks/useEvents";
import { EXPORT_LIMIT, useExportEvents } from "@/pages/Events/hooks/useExportEvents";
import styles from "./EventsPage.module.css";

const EventsPage = () => {
  const { filters, page, setFilters, setPage, searchText, setSearchText } = useEventFilters();

  const events = useEvents(filters, page);
  const exportFile = useExportEvents(filters);

  return (
    <div>
      <PageHeader title="Security Events" />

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

      <QueryBoundary query={events}>
        {(data) => (
          <>
            <DataTable
              caption="Security events"
              hideCaption
              columns={eventColumns}
              data={data.items}
              getRowId={(event) => event.id}
              emptyContent="No events found."
            />
            <Pagination page={page} total={data.total} pageSize={data.pageSize} onPageChange={setPage} />
          </>
        )}
      </QueryBoundary>

      <div className={styles.actions}>
        <Button size="sm" disabled={exportFile.isPending} onClick={() => exportFile.mutate()}>
          Export Events (JSON)
        </Button>
        {events.data && events.data.total > EXPORT_LIMIT && (
          <p className={cx(shared.mutedText, styles.note)}>
            The file holds the newest {EXPORT_LIMIT} of the {events.data.total} matching events.
          </p>
        )}
        {exportFile.isError && <ErrorState message={messageFor(exportFile.error)} />}
      </div>
    </div>
  );
};

export default EventsPage;
