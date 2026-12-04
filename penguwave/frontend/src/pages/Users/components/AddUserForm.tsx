import { Button } from "@/shared/components/button";
import { Form } from "@/shared/components/form";
import { Select } from "@/shared/components/select";
import { TextField } from "@/shared/components/text-field";
import { useAddUserForm } from "@/pages/Users/hooks/useAddUserForm";
import { ROLE_OPTIONS, USERS_TEXT } from "@/pages/Users/constants";
import styles from "./AddUserForm.module.css";

export interface AddUserFormProps {
  onCreated: () => void;
}

/** Creates a user through the API (K15). Errors show next to the form. */
export const AddUserForm = ({ onCreated }: AddUserFormProps) => {
  const form = useAddUserForm(onCreated);

  return (
    <Form className={styles.panel} title={USERS_TEXT.form.title} error={form.error} onSubmit={form.submit}>
      <TextField
        label={USERS_TEXT.form.emailLabel}
        type="email"
        autoComplete="off"
        value={form.email}
        onChange={(e) => form.setEmail(e.target.value)}
        placeholder={USERS_TEXT.form.emailPlaceholder}
        required
      />
      <TextField
        label={USERS_TEXT.form.passwordLabel}
        type="password"
        autoComplete="new-password"
        hint={USERS_TEXT.form.passwordHint}
        minLength={15}
        maxLength={128}
        value={form.password}
        onChange={(e) => form.setPassword(e.target.value)}
        required
      />
      <Select label={USERS_TEXT.form.role} options={ROLE_OPTIONS} value={form.role} onValueChange={form.setRole} />
      <Button className={styles.submit} type="submit" variant="primary" disabled={form.isPending}>
        {USERS_TEXT.form.submit}
      </Button>
    </Form>
  );
};
