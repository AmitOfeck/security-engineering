import { useState, type FormEvent } from "react";
import { messageFor } from "../../../api/errors";
import { isRole, type Role } from "../../../api/types";
import { Button } from "../../../components/ui/Button";
import { Select } from "../../../components/ui/Select";
import { TextField } from "../../../components/ui/TextField";
import { useToast } from "../../../components/ui/toastContext";
import { useUserMutations } from "../hooks/useUserMutations";
import styles from "../UsersPage.module.css";

/** Creates a user through the API (K15). Errors show next to the form. */
export function AddUserForm({ onCreated }: { onCreated: () => void }) {
  const { create } = useUserMutations();
  const showToast = useToast();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<Role>("analyst");
  const [error, setError] = useState<string | null>(null);

  function submit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    create.mutate(
      { email, password, role },
      {
        onSuccess: () => {
          showToast({ tone: "success", text: "User created" });
          onCreated();
        },
        onError: (failure) => setError(messageFor(failure)),
        // The password goes after every attempt: from the field, and from
        // the mutation's variables in the cache (D-112).
        onSettled: () => {
          setPassword("");
          create.reset();
        },
      },
    );
  }

  return (
    <div className={styles.form}>
      <h2 className={styles.formTitle}>New User</h2>
      <form onSubmit={submit}>
        {error && (
          <p role="alert" className={styles.formError}>
            {error}
          </p>
        )}
        <div className={styles.formRow}>
          <TextField
            label="Email"
            type="email"
            autoComplete="off"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="user@penguwave.io"
            required
          />
        </div>
        <div className={styles.formRow}>
          <TextField
            label="Password"
            type="password"
            autoComplete="new-password"
            aria-describedby="new-password-hint"
            minLength={15}
            maxLength={128}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
          <p id="new-password-hint" className={styles.hint}>
            15-128 characters
          </p>
        </div>
        <div className={styles.formRow}>
          <Select label="Role" value={role} onChange={(e) => isRole(e.target.value) && setRole(e.target.value)}>
            <option value="admin">Admin</option>
            <option value="analyst">Analyst</option>
            <option value="viewer">Viewer</option>
          </Select>
        </div>
        <Button type="submit" variant="primary" disabled={create.isPending}>
          Create User
        </Button>
      </form>
    </div>
  );
}
