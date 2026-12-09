import { useState, type FormEvent } from "react";
import { messageFor } from "@/lib/api/errors";
import { USERS_TEXT } from "@/pages/Users/constants";
import type { Role } from "@shared/types";
import { useToast } from "@/shared/components/toast";
import { useUserMutations } from "./useUserMutations";

/**
 * The new-user form: its fields, its error and the submit flow.
 * Errors stay next to the form; success is a toast.
 */
export const useAddUserForm = (onCreated: () => void) => {
  const { create } = useUserMutations();
  const showToast = useToast();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<Role>("analyst");
  const [error, setError] = useState<string | null>(null);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    create.mutate(
      { email, password, role },
      {
        onSuccess: () => {
          showToast({ tone: "success", text: USERS_TEXT.toast.created });
          onCreated();
        },
        onError: (failure) => setError(messageFor(failure)),
        // The password goes after every attempt: from the field, and from
        // the mutation's variables in the cache.
        onSettled: () => {
          setPassword("");
          create.reset();
        },
      },
    );
  };

  return {
    email,
    password,
    role,
    error,
    isPending: create.isPending,
    setEmail,
    setPassword,
    /** The select reports only roles from its options. */
    setRole,
    submit,
  };
};
