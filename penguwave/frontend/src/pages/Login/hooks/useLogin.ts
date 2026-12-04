import { useActionState } from "react";
import { messageFor } from "@/lib/api/errors";
import { signIn } from "@/lib/auth";

export interface LoginState {
  /** Kept so a failed attempt does not clear the email. The password is never kept. */
  email: string;
  error: string | null;
}

const INITIAL: LoginState = { email: "", error: null };

const field = (form: FormData, name: string): string => {
  const value = form.get(name);
  return typeof value === "string" ? value : "";
};

/**
 * Submits the login form through a React form action. React resets the form
 * after every attempt, so the password field is always empty afterwards, and
 * the password lives only in the FormData of that one call. A mutation would
 * keep it as `variables` in the cache, so none is used here.
 */
export const useLogin = () => {
  return useActionState(async (_previous: LoginState, form: FormData): Promise<LoginState> => {
    const email = field(form, "email");
    try {
      await signIn(email, field(form, "password"));
      return { email, error: null };
    } catch (error) {
      // One message for every 401, so the page does not say which part was wrong (AC-8).
      return { email, error: messageFor(error, "login") };
    }
  }, INITIAL);
};
