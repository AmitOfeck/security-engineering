import { useState } from "react";
import { messageFor } from "@/lib/api/errors";
import { Button } from "@/shared/components/button";
import { ConfirmDialog } from "@/shared/components/confirm-dialog";
import { EmptyState } from "@/shared/components/empty-state";
import { ErrorState } from "@/shared/components/error-state";
import { LoadingState } from "@/shared/components/loading-state";
import { useAuth } from "@/lib/auth";
import { AddUserForm } from "@/pages/Users/components/AddUserForm";
import { UsersTable } from "@/pages/Users/components/UsersTable";
import { useConfirmUserAction } from "@/pages/Users/hooks/useConfirmUserAction";
import { useUserMutations } from "@/pages/Users/hooks/useUserMutations";
import { useUsers } from "@/pages/Users/hooks/useUsers";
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
    <div>
      <div className={styles.header}>
        <h1 className={styles.title}>User Management</h1>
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
