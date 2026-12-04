import type { User } from "../../api/types";
import { Badge } from "../../components/ui/Badge";
import { Button } from "../../components/ui/Button";
import { Table } from "../../components/ui/Table";

interface UsersTableProps {
  users: User[];
  onDelete: (user: User) => void;
}

export function UsersTable({ users, onDelete }: UsersTableProps) {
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
            <td>{user.role}</td>
            <td>
              <Badge tone={user.status === "active" ? "success" : "neutral"}>{user.status}</Badge>
            </td>
            <td>
              <Button variant="danger" size="sm" onClick={() => onDelete(user)}>
                Delete
              </Button>
            </td>
          </tr>
        ))}
      </tbody>
    </Table>
  );
}
