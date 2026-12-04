import { request } from "./client";
import type { SecurityEvent } from "./types";

export function getEvents(): Promise<SecurityEvent[]> {
  return request<SecurityEvent[]>("/events");
}
