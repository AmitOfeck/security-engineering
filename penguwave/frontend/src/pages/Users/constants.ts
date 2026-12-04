import { ROLES, type Role } from "@shared/types";
import type { SelectOption } from "@/shared/components/select";

/** How each role is shown (D-124). A new role in @shared/types fails the build until it has a label. */
export const ROLE_LABELS: Record<Role, string> = {
  admin: "Admin",
  analyst: "Analyst",
  viewer: "Viewer",
};

export const ROLE_OPTIONS: SelectOption<Role>[] = ROLES.map((role) => ({ value: role, label: ROLE_LABELS[role] }));
