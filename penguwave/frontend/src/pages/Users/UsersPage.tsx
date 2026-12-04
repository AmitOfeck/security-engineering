import { useState } from "react";
import { messageFor } from "@/lib/api/errors";
import { Button } from "@/shared/components/button";
import { ConfirmDialog } from "@/shared/components/confirm-dialog";
import { ErrorState } from "@/shared/components/error-state";
import { DataTable } from "@/shared/components/data-table";
import { useAuth } from "@/lib/auth";
import { AddUserForm } from "@/pages/Users/components/AddUserForm";
import { buildUserColumns } from "@/pages/Users/components/userColumns";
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

  const columns = buildUserColumns({
    currentUserId: auth.status === "authenticated" ? auth.user.id : null,
    onRoleChange: changeRole,
    onStatusChange: (user, status) => (status === "disabled" ? confirm.ask("disable", user) : changeStatus(user, status)),
    onDelete: (user) => confirm.ask("delete", user),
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

      {users.isError ? (
        <ErrorState message={messageFor(users.error)} onRetry={() => void users.refetch()} />
      ) : (
        <DataTable
          caption="Users"
          hideCaption
          columns={columns}
          data={users.data ?? []}
          getRowId={(user) => user.id}
          isLoading={users.isPending}
          emptyContent="No users."
        />
      )}

      <ConfirmDialog {...confirm.dialog} />
    </div>
  );
}
