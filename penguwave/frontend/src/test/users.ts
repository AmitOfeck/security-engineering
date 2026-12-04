import type { User } from "../api/types";

/** The seed users as GET /api/users returns them. */
export const USERS: User[] = [
  { id: "usr-001", email: "admin@penguwave.io", role: "admin", status: "active" },
  { id: "usr-002", email: "analyst@penguwave.io", role: "analyst", status: "active" },
  { id: "usr-003", email: "viewer@penguwave.io", role: "viewer", status: "disabled" },
] as User[];
