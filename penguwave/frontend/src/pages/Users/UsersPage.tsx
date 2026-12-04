import { useState } from "react";
import { Button } from "@/shared/components/button";
import { ConfirmDialog } from "@/shared/components/confirm-dialog";
import { DataTable } from "@/shared/components/data-table";
import { PageHeader } from "@/shared/components/page-header";
import { QueryBoundary } from "@/shared/components/query-boundary";
import { useAuth } from "@/lib/auth";
import { AddUserForm } from "@/pages/Users/components/AddUserForm";
import { buildUserColumns } from "@/pages/Users/components/userColumns";
import { useConfirmUserAction } from "@/pages/Users/hooks/useConfirmUserAction";
import { useUserMutations } from "@/pages/Users/hooks/useUserMutations";
import { useUsers } from "@/pages/Users/hooks/useUsers";
import { USERS_TEXT } from "@/pages/Users/constants";

/** User management for holders of users:manage; the route checks the permission (K3). */
const UsersPage = () => {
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
      <PageHeader
        title={USERS_TEXT.list.title}
        actions={
          <Button variant="primary" onClick={() => setShowForm(!showForm)}>
            {showForm ? USERS_TEXT.list.cancel : USERS_TEXT.list.addUser}
          </Button>
        }
      />

      {showForm && <AddUserForm onCreated={() => setShowForm(false)} />}

      <QueryBoundary query={users}>
        {(data) => (
          <DataTable
            caption={USERS_TEXT.list.caption}
            hideCaption
            columns={columns}
            data={data}
            getRowId={(user) => user.id}
            emptyContent={USERS_TEXT.list.empty}
          />
        )}
      </QueryBoundary>

      <ConfirmDialog {...confirm.dialog} />
    </div>
  );
};

export default UsersPage;
