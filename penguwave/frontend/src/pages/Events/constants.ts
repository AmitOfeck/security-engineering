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
