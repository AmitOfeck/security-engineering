import { useState } from "react";
import { messageFor } from "../../api/errors";
import { Button } from "../../components/ui/Button";
import { ConfirmDialog } from "../../components/ui/ConfirmDialog";
import { EmptyState } from "../../components/ui/EmptyState";
import { ErrorState } from "../../components/ui/ErrorState";
import { LoadingState } from "../../components/ui/LoadingState";
import { useAuth } from "../../auth/hooks/useAuth";
import { AddUserForm } from "./components/AddUserForm";
import { UsersTable } from "./components/UsersTable";
import { useConfirmUserAction } from "./hooks/useConfirmUserAction";
import { useUserMutations } from "./hooks/useUserMutations";
import { useUsers } from "./hooks/useUsers";
import styles from "./UsersPage.module.css";

/** User management for holders of users:manage; the route checks the permission (K3). */
export default function UsersPage() {
  const auth = useAuth();
  const users = useUsers();
  const { changeRole, changeStatus, remove } = useUserMutations();
  const [showForm, setShowForm] = useState(false);
  const confirm = useConfirmUserAction({
    disable: (user) => changeStatus(user, "disabled"),
    delete: remove,
  });

  return (
    <div className="page-container">
      <div className={styles.header}>
        <h1>User Management</h1>
        <Button variant="primary" onClick={() => setShowForm(!showForm)}>
          {showForm ? "Cancel" : "Add User"}
        </Button>
      </div>

      {showForm && <AddUserForm onCreated={() => setShowForm(false)} />}

      {users.isPending && <LoadingState />}
      {users.isError && <ErrorState message={messageFor(users.error)} onRetry={() => void users.refetch()} />}
      {users.isSuccess && (
        <>
          <UsersTable
            users={users.data}
            currentUserId={auth.status === "authenticated" ? auth.user.id : null}
            onRoleChange={changeRole}
            onStatusChange={(user, status) => (status === "disabled" ? confirm.ask("disable", user) : changeStatus(user, status))}
            onDelete={(user) => confirm.ask("delete", user)}
          />
          {users.data.length === 0 && <EmptyState>No users.</EmptyState>}
        </>
      )}

      <ConfirmDialog {...confirm.dialog} />
    </div>
  );
}
