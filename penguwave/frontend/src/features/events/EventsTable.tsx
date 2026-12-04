import { useNavigate } from "react-router-dom";
import type { SecurityEvent } from "../../api/types";
import { Table } from "../../components/ui/Table";
import { formatTimestamp } from "../../lib/formatTimestamp";
import { SeverityBadge } from "./SeverityBadge";
import styles from "./EventsTable.module.css";

/** The events list (F2). A row opens the event's own page (K30). */
export function EventsTable({ events }: { events: SecurityEvent[] }) {
  const navigate = useNavigate();
  return (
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
        {events.map((event) => (
          <tr
            key={event.id}
            onClick={() => navigate(`/events/${encodeURIComponent(event.id)}`)}
            className={styles.clickableRow}
          >
            <td>
              <SeverityBadge severity={event.severity} />
            </td>
            <td>{event.title}</td>
            <td className={styles.mono}>{event.assetHostname}</td>
            <td className={styles.mono}>{event.sourceIp}</td>
            <td>{formatTimestamp(event.timestamp)}</td>
          </tr>
        ))}
      </tbody>
    </Table>
  );
}
