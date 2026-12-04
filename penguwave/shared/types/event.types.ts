// The event shapes of the API, shared by the frontend and the backend (D-121).
// They mirror agent-os/product/api-spec.md exactly.

export const SEVERITIES = ['HIGH', 'MEDIUM', 'LOW'] as const;
export type Severity = (typeof SEVERITIES)[number];

export const isSeverity = (value: string): value is Severity =>
  (SEVERITIES as readonly string[]).includes(value);

/** The contract's event shape. No owner id (D-13). */
export interface SecurityEvent {
  id: string;
  timestamp: string;
  severity: Severity;
  title: string;
  description: string;
  assetHostname: string;
  assetIp: string;
  sourceIp: string;
  tags: string[];
}

/** `GET /api/events` with `page` or `pageSize` (D-11). */
export interface EventPage {
  items: SecurityEvent[];
  total: number;
  page: number;
  pageSize: number;
}
