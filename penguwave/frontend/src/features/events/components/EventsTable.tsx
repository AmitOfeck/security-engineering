import { Link } from "react-router-dom";
import type { SecurityEvent } from "../../../api/types";
import { Table } from "../../../components/ui/Table";
import { formatTimestamp } from "../../../lib/formatTimestamp";
import { SeverityBadge } from "./SeverityBadge";
import styles from "./EventsTable.module.css";

/** The events list (F2). Each title is a link to the event's own page, so the keyboard reaches it (K26, K30). */
export function EventsTable({ events }: { events: SecurityEvent[] }) {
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
          <tr key={event.id}>
            <td>
              <SeverityBadge severity={event.severity} />
            </td>
            <td>
              <Link className={styles.title} to={`/events/${encodeURIComponent(event.id)}`}>
                {event.title}
              </Link>
            </td>
            <td className={styles.mono}>{event.assetHostname}</td>
            <td className={styles.mono}>{event.sourceIp}</td>
            <td>{formatTimestamp(event.timestamp)}</td>
          </tr>
        ))}
      </tbody>
    </Table>
  );
}
