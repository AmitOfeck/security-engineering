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
import { EVENTS_TEXT } from "@/pages/Events/constants";
import { useEventFilters } from "@/pages/Events/hooks/useEventFilters";
import { useEvents } from "@/pages/Events/hooks/useEvents";
import { usePageInRange } from "@/pages/Events/hooks/usePageInRange";
import { EXPORT_LIMIT, useExportEvents } from "@/pages/Events/hooks/useExportEvents";
import styles from "./EventsPage.module.css";

const EventsPage = () => {
  const { filters, page, setFilters, setPage, searchText, setSearchText } = useEventFilters();

  const events = useEvents(filters, page);
  usePageInRange(page, events.isPlaceholderData ? undefined : events.data, setPage);
  const exportFile = useExportEvents(filters);

  return (
    <div>
      <PageHeader title={EVENTS_TEXT.list.title} />

      <EventFilters
        filters={filters}
        searchText={searchText}
        onSearchTextChange={setSearchText}
        onSeverityChange={(severity) => setFilters({ severity })}
        onClearTag={() => setFilters({ tag: undefined })}
      />

      {filters.search && events.data && !events.isPlaceholderData && (
        <p>
          {EVENTS_TEXT.list.resultsFor} <strong>{filters.search}</strong> {EVENTS_TEXT.list.resultsCount(events.data.total)}
        </p>
      )}

      <QueryBoundary query={events}>
        {(data) => (
          <>
            <DataTable
              caption={EVENTS_TEXT.list.caption}
              hideCaption
              columns={eventColumns}
              data={data.items}
              getRowId={(event) => event.id}
              emptyContent={EVENTS_TEXT.list.empty}
            />
            <Pagination page={page} total={data.total} pageSize={data.pageSize} onPageChange={setPage} />
          </>
        )}
      </QueryBoundary>

      <div className={styles.actions}>
        <Button size="sm" disabled={exportFile.isPending} onClick={() => exportFile.mutate()}>
          {EVENTS_TEXT.list.export}
        </Button>
        {events.data && events.data.total > EXPORT_LIMIT && (
          <p className={cx(shared.mutedText, styles.note)}>
            {EVENTS_TEXT.list.exportNote(EXPORT_LIMIT, events.data.total)}
          </p>
        )}
        {exportFile.isError && <ErrorState message={messageFor(exportFile.error)} />}
      </div>
    </div>
  );
};

export default EventsPage;
