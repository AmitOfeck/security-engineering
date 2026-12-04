import { Button } from "../../../components/ui/Button";
import { Select } from "../../../components/ui/Select";
import { TextField } from "../../../components/ui/TextField";
import { useAddUserForm } from "../hooks/useAddUserForm";
import styles from "./AddUserForm.module.css";

/** Creates a user through the API (K15). Errors show next to the form. */
export function AddUserForm({ onCreated }: { onCreated: () => void }) {
  const form = useAddUserForm(onCreated);

  return (
    <div className={styles.form}>
      <h2 className={styles.formTitle}>New User</h2>
      <form onSubmit={form.submit}>
        {form.error && (
          <p role="alert" className={styles.formError}>
            {form.error}
          </p>
        )}
        <div className={styles.formRow}>
          <TextField
            label="Email"
            type="email"
            autoComplete="off"
            value={form.email}
            onChange={(e) => form.setEmail(e.target.value)}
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
            value={form.password}
            onChange={(e) => form.setPassword(e.target.value)}
            required
          />
          <p id="new-password-hint" className={styles.hint}>
            15-128 characters
          </p>
        </div>
        <div className={styles.formRow}>
          <Select label="Role" value={form.role} onChange={(e) => form.setRole(e.target.value)}>
            <option value="admin">Admin</option>
            <option value="analyst">Analyst</option>
            <option value="viewer">Viewer</option>
          </Select>
        </div>
        <Button type="submit" variant="primary" disabled={form.isPending}>
          Create User
        </Button>
      </form>
    </div>
  );
}
