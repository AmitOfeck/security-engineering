import type { Role, User, UserStatus } from "@shared/types";
import { Badge } from "@/shared/components/badge";
import { Button } from "@/shared/components/button";
import type { Column } from "@/shared/components/data-table";
import { Select } from "@/shared/components/select";
import { ROLE_OPTIONS, USERS_TEXT } from "@/pages/Users/constants";
import shared from "@/shared/components/shared.module.css";
import styles from "./userColumns.module.css";

export interface UserColumnsOptions {
  /** The signed-in admin. The server refuses self-changes (D-15); the row says so up front. */
  currentUserId: string | null;
  onRoleChange: (user: User, role: Role) => void;
  onStatusChange: (user: User, status: UserStatus) => void;
  onDelete: (user: User) => void;
}

/** The columns of the users list (D-123). Built from the page's handlers. */
export const buildUserColumns = ({
  currentUserId,
  onRoleChange,
  onStatusChange,
  onDelete,
}: UserColumnsOptions): Column<User>[] => {
  const isSelf = (user: User) => user.id === currentUserId;

  return [
    {
      key: "email",
      header: USERS_TEXT.columns.email,
      renderCell: (user) => (
        <>
          {user.email}
          {isSelf(user) && <span className={styles.self}>{USERS_TEXT.columns.you}</span>}
        </>
      ),
    },
    {
      key: "role",
      header: USERS_TEXT.columns.role,
      renderCell: (user) => (
        <Select
          label={USERS_TEXT.columns.roleFor(user.email)}
          hideLabel
          size="sm"
          options={ROLE_OPTIONS}
          value={user.role}
          onValueChange={(role) => onRoleChange(user, role)}
          disabled={isSelf(user)}
        />
      ),
    },
    {
      key: "status",
      header: USERS_TEXT.columns.status,
      renderCell: (user) => <Badge tone={user.status === "active" ? "success" : "neutral"}>{user.status}</Badge>,
    },
    {
      key: "actions",
      header: USERS_TEXT.columns.actions,
      cellClassName: shared.buttonRow,
      renderCell: (user) => {
        const nextStatus: UserStatus = user.status === "active" ? "disabled" : "active";
        const statusLabel = user.status === "active" ? USERS_TEXT.columns.disable : USERS_TEXT.columns.enable;
        return (
          <>
            <Button
              size="sm"
              aria-label={USERS_TEXT.columns.actionFor(statusLabel, user.email)}
              disabled={isSelf(user)}
              onClick={() => onStatusChange(user, nextStatus)}
            >
              {statusLabel}
            </Button>
            <Button
              variant="danger"
              size="sm"
              aria-label={USERS_TEXT.columns.actionFor(USERS_TEXT.columns.delete, user.email)}
              disabled={isSelf(user)}
              onClick={() => onDelete(user)}
            >
              {USERS_TEXT.columns.delete}
            </Button>
          </>
        );
      },
    },
  ];
};
