import { Button } from "@/shared/components/button";
import { Form } from "@/shared/components/form";
import { Select } from "@/shared/components/select";
import { TextField } from "@/shared/components/text-field";
import { useAddUserForm } from "@/pages/Users/hooks/useAddUserForm";
import { ROLE_OPTIONS } from "@/pages/Users/constants";
import styles from "./AddUserForm.module.css";

export interface AddUserFormProps {
  onCreated: () => void;
}

/** Creates a user through the API (K15). Errors show next to the form. */
export const AddUserForm = ({ onCreated }: AddUserFormProps) => {
  const form = useAddUserForm(onCreated);

  return (
    <Form className={styles.panel} title="New User" error={form.error} onSubmit={form.submit}>
      <TextField
        label="Email"
        type="email"
        autoComplete="off"
        value={form.email}
        onChange={(e) => form.setEmail(e.target.value)}
        placeholder="user@penguwave.io"
        required
      />
      <TextField
        label="Password"
        type="password"
        autoComplete="new-password"
        hint="15-128 characters"
        minLength={15}
        maxLength={128}
        value={form.password}
        onChange={(e) => form.setPassword(e.target.value)}
        required
      />
      <Select label="Role" options={ROLE_OPTIONS} value={form.role} onValueChange={form.setRole} />
      <Button className={styles.submit} type="submit" variant="primary" disabled={form.isPending}>
        Create User
      </Button>
    </Form>
  );
};
