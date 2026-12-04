import { Link } from "react-router-dom";
import type { SecurityEvent } from "@shared/types";
import type { DetailField } from "@/shared/components/detail-list";
import { formatTimestamp } from "@/shared/utils/formatTimestamp";
import { EVENTS_TEXT } from "@/pages/Events/constants";
import { SeverityBadge } from "./SeverityBadge";
import styles from "./eventFields.module.css";

const tagLink = (tag: string): string => `/events?${new URLSearchParams({ tag }).toString()}`;

/** The fields of one event's page (K30, D-126). */
export const eventFields: DetailField<SecurityEvent>[] = [
  { key: "severity", label: EVENTS_TEXT.detail.severity, renderValue: (event) => <SeverityBadge severity={event.severity} /> },
  // Plain text only: event text often quotes attacker content (D-18).
  { key: "description", label: EVENTS_TEXT.detail.description, renderValue: (event) => event.description, valueClassName: styles.description },
  { key: "asset", label: EVENTS_TEXT.detail.asset, renderValue: (event) => `${event.assetHostname} (${event.assetIp})` },
  { key: "sourceIp", label: EVENTS_TEXT.detail.sourceIp, renderValue: (event) => event.sourceIp },
  {
    key: "tags",
    label: EVENTS_TEXT.detail.tags,
    valueClassName: styles.tags,
    renderValue: (event) =>
      event.tags.map((tag) => (
        <Link key={tag} to={tagLink(tag)}>
          {tag}
        </Link>
      )),
  },
  { key: "timestamp", label: EVENTS_TEXT.detail.timestamp, renderValue: (event) => formatTimestamp(event.timestamp) },
];
