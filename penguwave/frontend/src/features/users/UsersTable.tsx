import { isRole, type Role, type User, type UserStatus } from "../../api/types";
import { Badge } from "../../components/ui/Badge";
import { Button } from "../../components/ui/Button";
import { Select } from "../../components/ui/Select";
import { Table } from "../../components/ui/Table";
import styles from "./UsersTable.module.css";

interface UsersTableProps {
  users: User[];
  onRoleChange: (user: User, role: Role) => void;
  onStatusChange: (user: User, status: UserStatus) => void;
  onDelete: (user: User) => void;
}

export function UsersTable({ users, onRoleChange, onStatusChange, onDelete }: UsersTableProps) {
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
          <tr key={user.id}>
            <td>{user.email}</td>
            <td>
              <Select
                label={`Role for ${user.email}`}
                hideLabel
                size="sm"
                value={user.role}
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
              {user.status === "active" ? (
                <Button size="sm" aria-label={`Disable ${user.email}`} onClick={() => onStatusChange(user, "disabled")}>
                  Disable
                </Button>
              ) : (
                <Button size="sm" aria-label={`Enable ${user.email}`} onClick={() => onStatusChange(user, "active")}>
                  Enable
                </Button>
              )}
              <Button variant="danger" size="sm" aria-label={`Delete ${user.email}`} onClick={() => onDelete(user)}>
                Delete
              </Button>
            </td>
          </tr>
        ))}
      </tbody>
    </Table>
  );
}
