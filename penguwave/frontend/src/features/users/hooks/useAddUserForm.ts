import { useState, type FormEvent } from "react";
import { messageFor } from "../../../api/errors";
import { isRole, type Role } from "../../../api/types";
import { useToast } from "../../../components/ui/toastContext";
import { useUserMutations } from "./useUserMutations";

/**
 * The new-user form: its fields, its error and the submit flow (D-56).
 * Errors stay next to the form; success is a toast (D-57).
 */
export function useAddUserForm(onCreated: () => void) {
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

  return {
    email,
    password,
    role,
    error,
    isPending: create.isPending,
    setEmail,
    setPassword,
    /** Ignores a value that is not a role, so the select cannot send one. */
    setRole: (value: string) => {
      if (isRole(value)) setRole(value);
    },
    submit,
  };
}
