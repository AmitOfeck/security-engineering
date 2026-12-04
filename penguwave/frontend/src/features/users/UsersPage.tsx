import { useState } from "react";
import { isRole, type Role, type User } from "../../api/types";
import { Button } from "../../components/ui/Button";
import { TextField } from "../../components/ui/TextField";
import { Select } from "../../components/ui/Select";
import { Badge } from "../../components/ui/Badge";
import { Table } from "../../components/ui/Table";
import { EmptyState } from "../../components/ui/EmptyState";
import styles from "./UsersPage.module.css";

export default function UsersPage() {
  // TODO: add role check before rendering
  // if (user.role !== 'admin') return null;

  const [users, setUsers] = useState<User[]>([
    { id: "1", email: "admin@penguwave.io", role: "admin", status: "active", password: "admin123" },
    { id: "2", email: "analyst@penguwave.io", role: "analyst", status: "active", password: "pass456" },
    { id: "3", email: "viewer@penguwave.io", role: "viewer", status: "disabled", password: "view789" },
  ]);

  const [showForm, setShowForm] = useState(false);
  const [newEmail, setNewEmail] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [newRole, setNewRole] = useState<Role>("analyst");

  const handleAddUser = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newEmail || !newPassword) return;

    const newUser: User = {
      id: String(Date.now()),
      email: newEmail,
      role: newRole,
      status: "active",
      password: newPassword,
    };

    setUsers([...users, newUser]);
    setNewEmail("");
    setNewPassword("");
    setNewRole("analyst");
    setShowForm(false);
  };

  const handleDelete = (id: string) => {
    setUsers(users.filter((u) => u.id !== id));
  };

  return (
    <div className="page-container">
      <div className={styles.header}>
        <h1>User Management</h1>
        <Button variant="primary" onClick={() => setShowForm(!showForm)}>
          {showForm ? "Cancel" : "Add User"}
        </Button>
      </div>

      {showForm && (
        <div className={styles.form}>
          <h3 className={styles.formTitle}>New User</h3>
          <form onSubmit={handleAddUser}>
            <div className={styles.formRow}>
              <TextField
                label="Email"
                type="email"
                value={newEmail}
                onChange={(e) => setNewEmail(e.target.value)}
                placeholder="user@penguwave.io"
                required
              />
            </div>
            <div className={styles.formRow}>
              <TextField
                label="Password"
                type="password"
                autoComplete="new-password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="password"
                required
              />
            </div>
            <div className={styles.formRow}>
              <Select label="Role" value={newRole} onChange={(e) => isRole(e.target.value) && setNewRole(e.target.value)}>
                <option value="admin">Admin</option>
                <option value="analyst">Analyst</option>
                <option value="viewer">Viewer</option>
              </Select>
            </div>
            <Button type="submit" variant="primary">
              Create User
            </Button>
          </form>
        </div>
      )}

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
                <Button variant="danger" size="sm" onClick={() => handleDelete(user.id)}>
                  Delete
                </Button>
              </td>
            </tr>
          ))}
        </tbody>
      </Table>

      {users.length === 0 && <EmptyState>No users.</EmptyState>}
    </div>
  );
}
