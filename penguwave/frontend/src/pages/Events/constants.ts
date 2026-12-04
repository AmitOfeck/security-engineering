import { SEVERITIES, type Severity } from "@shared/types";
import type { SelectOption } from "@/shared/components/select";

/** How each severity is shown in controls (D-124). */
export const SEVERITY_LABELS: Record<Severity, string> = {
  HIGH: "High",
  MEDIUM: "Medium",
  LOW: "Low",
};

/** The severity filter's "no filter" entry. */
export const ALL_SEVERITIES = "ALL";

export const SEVERITY_FILTER_OPTIONS: SelectOption<Severity | typeof ALL_SEVERITIES>[] = [
  { value: ALL_SEVERITIES, label: "All Severities" },
  ...SEVERITIES.map((severity) => ({ value: severity, label: SEVERITY_LABELS[severity] })),
];

/** Every text the events pages show (D-131). */
export const EVENTS_TEXT = {
  list: {
    title: "Security Events",
    caption: "Security events",
    empty: "No events found.",
    resultsFor: "Showing results for:",
    resultsCount: (total: number) => `(${total} events)`,
    export: "Export Events (JSON)",
    exportNote: (limit: number, total: number) => `The file holds the newest ${limit} of the ${total} matching events.`,
  },
  filters: {
    search: "Search events",
    searchPlaceholder: "Search events...",
    severity: "Severity",
    tag: "Tag:",
    clearTag: "Clear tag",
  },
  columns: {
    severity: "Severity",
    title: "Title",
    asset: "Asset",
    sourceIp: "Source IP",
    timestamp: "Timestamp",
  },
  detail: {
    /** Fixed, so a missing event and another user's event look the same (D-5). */
    notFound: "Event not found",
    raw: "Raw Event Data",
    severity: "Severity",
    description: "Description",
    asset: "Asset",
    sourceIp: "Source IP",
    tags: "Tags",
    timestamp: "Timestamp",
  },
} as const;
