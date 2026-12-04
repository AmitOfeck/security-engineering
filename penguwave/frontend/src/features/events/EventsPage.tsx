import { useState } from "react";
import { messageFor } from "../../api/errors";
import { isSeverity, type SecurityEvent } from "../../api/types";
import { Button } from "../../components/ui/Button";
import { TextField } from "../../components/ui/TextField";
import { Select } from "../../components/ui/Select";
import { Badge, type BadgeTone } from "../../components/ui/Badge";
import { Table } from "../../components/ui/Table";
import { EmptyState } from "../../components/ui/EmptyState";
import { ErrorState } from "../../components/ui/ErrorState";
import { LoadingState } from "../../components/ui/LoadingState";
import { SEARCH_MAX } from "./eventQuery";
import { formatTimestamp } from "../../lib/formatTimestamp";
import { Pagination } from "./Pagination";
import { useEventFilters } from "./useEventFilters";
import { useEvents } from "./useEvents";
import styles from "./EventsPage.module.css";

const severityTone: Record<SecurityEvent["severity"], BadgeTone> = {
  HIGH: "high",
  MEDIUM: "medium",
  LOW: "low",
};

export default function EventsPage() {
  const { filters, page, setFilters, setPage, searchText, setSearchText } = useEventFilters();
  const [selectedEvent, setSelectedEvent] = useState<SecurityEvent | null>(null);

  const events = useEvents(filters, page);
  const items = events.data?.items ?? [];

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

      {filters.search && events.data && (
        <p>
          Showing results for: <strong>{filters.search}</strong> ({events.data.total} events)
        </p>
      )}

      {events.isPending && <LoadingState />}
      {events.isError && <ErrorState message={messageFor(events.error)} onRetry={() => void events.refetch()} />}

      <Table caption="Security events" hideCaption>
        <thead>
          <tr>
            <th>Severity</th>
            <th>Title</th>
            <th>Asset</th>
            <th>Source IP</th>
            <th>Timestamp</th>
          </tr>
        </thead>
        <tbody>
          {items.map((event) => (
            <tr
              key={event.id}
              onClick={() => setSelectedEvent(event)}
              className={styles.clickableRow}
            >
              <td>
                <Badge tone={severityTone[event.severity]}>{event.severity}</Badge>
              </td>
              <td>{event.title}</td>
              <td className={styles.mono}>
                {event.assetHostname}
              </td>
              <td className={styles.mono}>
                {event.sourceIp}
              </td>
              <td>
                {formatTimestamp(event.timestamp)}
              </td>
            </tr>
          ))}
        </tbody>
      </Table>

      {events.isSuccess && items.length === 0 && <EmptyState>No events found.</EmptyState>}

      {events.data && (
        <Pagination page={page} total={events.data.total} pageSize={events.data.pageSize} onPageChange={setPage} />
      )}

      <div className={styles.actions}>
        <Button
          size="sm"
          onClick={() => {
            const blob = new Blob([JSON.stringify(items, null, 2)], { type: "application/json" });
            const url = URL.createObjectURL(blob);
            const a = document.createElement("a");
            a.href = url;
            a.download = "penguwave_events_export.json";
            a.click();
            // Revoke after the click has been handled, or the download can fail
            setTimeout(() => URL.revokeObjectURL(url), 0);
          }}
        >
          Export Events (JSON)
        </Button>
      </div>

      {/* Inline event detail */}
      {selectedEvent && (
        <div className="event-detail">
          <div className={styles.detailHeader}>
            <h2>{selectedEvent.title}</h2>
            <Button size="sm" onClick={() => setSelectedEvent(null)}>
              Close
            </Button>
          </div>
          <p>
            <strong>Severity:</strong>{" "}
            <Badge tone={severityTone[selectedEvent.severity]}>{selectedEvent.severity}</Badge>
          </p>
          <p>
            <strong>Description:</strong>
          </p>
          {/* Plain text only: event text often quotes attacker content (D-18) */}
          <p className="event-description">{selectedEvent.description}</p>
          <p>
            <strong>Asset:</strong> {selectedEvent.assetHostname} ({selectedEvent.assetIp})
          </p>
          <p>
            <strong>Source IP:</strong> {selectedEvent.sourceIp}
          </p>
          <p>
            <strong>Tags:</strong> {selectedEvent.tags.join(", ")}
          </p>
          <p>
            <strong>Timestamp:</strong> {formatTimestamp(selectedEvent.timestamp)}
          </p>
          <h3>Raw Event Data</h3>
          <pre>{JSON.stringify(selectedEvent, null, 2)}</pre>
        </div>
      )}
    </div>
  );
}
