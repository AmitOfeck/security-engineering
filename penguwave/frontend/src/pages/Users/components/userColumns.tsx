import { isRole, type Role, type User, type UserStatus } from "@shared/types";
import { Badge } from "@/shared/components/badge";
import { Button } from "@/shared/components/button";
import type { Column } from "@/shared/components/data-table";
import { Select } from "@/shared/components/select";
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
      header: "Email",
      renderCell: (user) => (
        <>
          {user.email}
          {isSelf(user) && <span className={styles.self}> (you)</span>}
        </>
      ),
    },
    {
      key: "role",
      header: "Role",
      renderCell: (user) => (
        <Select
          label={`Role for ${user.email}`}
          hideLabel
          size="sm"
          value={user.role}
          disabled={isSelf(user)}
          onChange={(e) => isRole(e.target.value) && onRoleChange(user, e.target.value)}
        >
          <option value="admin">Admin</option>
          <option value="analyst">Analyst</option>
          <option value="viewer">Viewer</option>
        </Select>
      ),
    },
    {
      key: "status",
      header: "Status",
      renderCell: (user) => <Badge tone={user.status === "active" ? "success" : "neutral"}>{user.status}</Badge>,
    },
    {
      key: "actions",
      header: "Actions",
      cellClassName: styles.actions,
      renderCell: (user) => {
        const nextStatus: UserStatus = user.status === "active" ? "disabled" : "active";
        const statusLabel = user.status === "active" ? "Disable" : "Enable";
        return (
          <>
            <Button
              size="sm"
              aria-label={`${statusLabel} ${user.email}`}
              disabled={isSelf(user)}
              onClick={() => onStatusChange(user, nextStatus)}
            >
              {statusLabel}
            </Button>
            <Button
              variant="danger"
              size="sm"
              aria-label={`Delete ${user.email}`}
              disabled={isSelf(user)}
              onClick={() => onDelete(user)}
            >
              Delete
            </Button>
          </>
        );
      },
    },
  ];
};
