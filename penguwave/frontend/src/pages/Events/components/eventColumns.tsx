import { Link } from "react-router-dom";
import type { SecurityEvent } from "@shared/types";
import type { Column } from "@/shared/components/data-table";
import { formatTimestamp } from "@/shared/utils/formatTimestamp";
import { EVENTS_TEXT } from "@/pages/Events/constants";
import { SeverityBadge } from "./SeverityBadge";
import styles from "./eventColumns.module.css";

/**
 * The columns of the events list (F2, D-123). Each title links to the event's
 * own page, so the keyboard reaches it (K26, K30).
 */
export const eventColumns: Column<SecurityEvent>[] = [
  {
    key: "severity",
    header: EVENTS_TEXT.columns.severity,
    renderCell: (event) => <SeverityBadge severity={event.severity} />,
  },
  {
    key: "title",
    header: EVENTS_TEXT.columns.title,
    renderCell: (event) => (
      <Link className={styles.title} to={`/events/${encodeURIComponent(event.id)}`}>
        {event.title}
      </Link>
    ),
  },
  { key: "asset", header: EVENTS_TEXT.columns.asset, renderCell: (event) => event.assetHostname, cellClassName: styles.mono },
  { key: "sourceIp", header: EVENTS_TEXT.columns.sourceIp, renderCell: (event) => event.sourceIp, cellClassName: styles.mono },
  { key: "timestamp", header: EVENTS_TEXT.columns.timestamp, renderCell: (event) => formatTimestamp(event.timestamp) },
];
