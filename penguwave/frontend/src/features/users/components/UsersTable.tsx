import { isRole, type Role, type User, type UserStatus } from "../../../api/types";
import { Badge } from "../../../components/ui/Badge";
import { Button } from "../../../components/ui/Button";
import { Select } from "../../../components/ui/Select";
import { Table } from "../../../components/ui/Table";
import styles from "./UsersTable.module.css";

interface UsersTableProps {
  users: User[];
  /** The signed-in admin. The server refuses self-changes (D-15); the row says so up front. */
  currentUserId: string | null;
  onRoleChange: (user: User, role: Role) => void;
  onStatusChange: (user: User, status: UserStatus) => void;
  onDelete: (user: User) => void;
}

export function UsersTable({ users, currentUserId, onRoleChange, onStatusChange, onDelete }: UsersTableProps) {
  return (
    <Table caption="Users" hideCaption>
      <thead>
        <tr>
          <th>Email</th>
          <th>Role</th>
          <th>Status</th>
          <th>Actions</th>
        </tr>
      </thead>
      <tbody>
        {users.map((user) => (
          <UserRow
            key={user.id}
            user={user}
            isSelf={user.id === currentUserId}
            onRoleChange={onRoleChange}
            onStatusChange={onStatusChange}
            onDelete={onDelete}
          />
        ))}
      </tbody>
    </Table>
  );
}

interface UserRowProps extends Omit<UsersTableProps, "users" | "currentUserId"> {
  user: User;
  isSelf: boolean;
}

function UserRow({ user, isSelf, onRoleChange, onStatusChange, onDelete }: UserRowProps) {
  const nextStatus: UserStatus = user.status === "active" ? "disabled" : "active";
  const statusLabel = user.status === "active" ? "Disable" : "Enable";
  return (
    <tr>
      <td>
        {user.email}
        {isSelf && <span className={styles.self}> (you)</span>}
      </td>
      <td>
        <Select
          label={`Role for ${user.email}`}
          hideLabel
          size="sm"
          value={user.role}
          disabled={isSelf}
          onChange={(e) => isRole(e.target.value) && onRoleChange(user, e.target.value)}
        >
          <option value="admin">Admin</option>
          <option value="analyst">Analyst</option>
          <option value="viewer">Viewer</option>
        </Select>
      </td>
      <td>
        <Badge tone={user.status === "active" ? "success" : "neutral"}>{user.status}</Badge>
      </td>
      <td className={styles.actions}>
        <Button
          size="sm"
          aria-label={`${statusLabel} ${user.email}`}
          disabled={isSelf}
          onClick={() => onStatusChange(user, nextStatus)}
        >
          {statusLabel}
        </Button>
        <Button
          variant="danger"
          size="sm"
          aria-label={`Delete ${user.email}`}
          disabled={isSelf}
          onClick={() => onDelete(user)}
        >
          Delete
        </Button>
      </td>
    </tr>
  );
}
