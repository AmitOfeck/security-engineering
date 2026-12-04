import { ROLES, type Role, type UserStatus } from "@shared/types";
import type { SelectOption } from "@/shared/components/select";

/** How each role is shown (D-124). A new role in @shared/types fails the build until it has a label. */
export const ROLE_LABELS: Record<Role, string> = {
  admin: "Admin",
  analyst: "Analyst",
  viewer: "Viewer",
};

export const ROLE_OPTIONS: SelectOption<Role>[] = ROLES.map((role) => ({ value: role, label: ROLE_LABELS[role] }));

/** Every text the users page shows (D-131). */
export const USERS_TEXT = {
  list: {
    title: "User Management",
    addUser: "Add User",
    cancel: "Cancel",
    caption: "Users",
    empty: "No users.",
  },
  columns: {
    email: "Email",
    role: "Role",
    status: "Status",
    actions: "Actions",
    you: " (you)",
    roleFor: (email: string) => `Role for ${email}`,
    enable: "Enable",
    disable: "Disable",
    delete: "Delete",
    actionFor: (action: string, email: string) => `${action} ${email}`,
  },
  form: {
    title: "New User",
    emailLabel: "Email",
    emailPlaceholder: "user@penguwave.io",
    passwordLabel: "Password",
    passwordHint: "15-128 characters",
    role: "Role",
    submit: "Create User",
  },
  confirm: {
    disable: {
      title: "Disable user",
      confirmLabel: "Disable",
      message: (email: string) => `Disable ${email}? They are signed out everywhere at once.`,
    },
    delete: {
      title: "Delete user",
      confirmLabel: "Delete",
      message: (email: string) => `Delete ${email}? This cannot be undone. Their events are kept.`,
    },
  },
  toast: {
    created: "User created",
    roleChanged: "Role changed",
    deleted: "User deleted",
    status: { active: "User enabled", disabled: "User disabled" } satisfies Record<UserStatus, string>,
  },
} as const;
