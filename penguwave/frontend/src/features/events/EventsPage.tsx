import { messageFor } from "../../api/errors";
import { isSeverity } from "../../api/types";
import { Button } from "../../components/ui/Button";
import { TextField } from "../../components/ui/TextField";
import { Select } from "../../components/ui/Select";
import { Badge } from "../../components/ui/Badge";
import { EmptyState } from "../../components/ui/EmptyState";
import { ErrorState } from "../../components/ui/ErrorState";
import { LoadingState } from "../../components/ui/LoadingState";
import { SEARCH_MAX } from "./hooks/eventQuery";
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
    <div className="page-container">
      <h1>Security Events</h1>

      <div className={styles.toolbar}>
        <TextField
          label="Search events"
          hideLabel
          type="search"
          placeholder="Search events..."
          maxLength={SEARCH_MAX}
          value={searchText}
          onChange={(e) => setSearchText(e.target.value)}
          className={styles.search}
        />
        <Select
          label="Severity"
          hideLabel
          value={filters.severity ?? "ALL"}
          onChange={(e) => setFilters({ severity: isSeverity(e.target.value) ? e.target.value : undefined })}
          className={styles.severity}
        >
          <option value="ALL">All Severities</option>
          <option value="HIGH">High</option>
          <option value="MEDIUM">Medium</option>
          <option value="LOW">Low</option>
        </Select>
      </div>

      {filters.tag && (
        <p className={styles.activeTag}>
          Tag: <Badge>{filters.tag}</Badge>
          <Button size="sm" onClick={() => setFilters({ tag: undefined })}>
            Clear tag
          </Button>
        </p>
      )}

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
