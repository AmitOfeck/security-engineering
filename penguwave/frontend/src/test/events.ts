import type { SecurityEvent } from "../api/types";

/** A test event; override any field. */
export function makeEvent(overrides: Partial<SecurityEvent> = {}): SecurityEvent {
  return {
    id: "evt-test",
    timestamp: "2026-01-01T00:00:00.000Z",
    severity: "HIGH",
    title: "Hostile event",
    description: "A description",
    assetHostname: "host-1",
    assetIp: "10.0.0.1",
    sourceIp: "203.0.113.5",
    tags: ["test"],
    userId: "usr-001",
    ...overrides,
  };
}

export function eventPage(items: SecurityEvent[], total = items.length, page = 1) {
  return { items, total, page, pageSize: 20 };
}
