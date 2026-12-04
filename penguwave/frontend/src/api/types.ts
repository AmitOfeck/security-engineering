// Types mirror agent-os/product/api-spec.md exactly (frontend.md). Lists of
// allowed values are kept as constants so values from the URL or a form can
// be checked against them.

export const SEVERITIES = ["HIGH", "MEDIUM", "LOW"] as const;
export type Severity = (typeof SEVERITIES)[number];

export const ROLES = ["admin", "analyst", "viewer"] as const;
export type Role = (typeof ROLES)[number];

export const USER_STATUSES = ["active", "disabled"] as const;
export type UserStatus = (typeof USER_STATUSES)[number];

export type Permission = "users:manage" | "events:read:all" | "events:read:own";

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
  userId: string;
}

/** `GET /api/events` with `page` or `pageSize` (D-11). */
export interface EventPage {
  items: SecurityEvent[];
  total: number;
  page: number;
  pageSize: number;
}

export interface User {
  id: string;
  email: string;
  role: Role;
  status: UserStatus;
  password: string;
}

/** The user in the login and refresh responses. */
export interface SessionUser {
  id: string;
  email: string;
  role: Role;
}

export interface SessionResponse {
  token: string;
  user: SessionUser;
}

/** `GET /api/auth/me` (D-104). */
export interface Me {
  id: string;
  email: string;
  role: Role;
  status: UserStatus;
  permissions: Permission[];
}

export interface NewUser {
  email: string;
  password: string;
  role: Role;
}

export interface MessageResponse {
  message: string;
}

export function isRole(value: string): value is Role {
  return (ROLES as readonly string[]).includes(value);
}

export function isSeverity(value: string): value is Severity {
  return (SEVERITIES as readonly string[]).includes(value);
}
