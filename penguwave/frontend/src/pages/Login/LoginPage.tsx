import { Navigate, useLocation } from "react-router-dom";
import { GENERIC_MESSAGE, SESSION_ENDED_MESSAGE } from "@/lib/api/errors";
import { Button } from "@/shared/components/button";
import { Form } from "@/shared/components/form";
import { PageHeader } from "@/shared/components/page-header";
import { TextField } from "@/shared/components/text-field";
import styles from "./LoginPage.module.css";
import { returnToFromState, useAuth } from "@/lib/auth";
import { useLogin } from "@/pages/Login/hooks/useLogin";
import { LOGIN_TEXT } from "@/pages/Login/constants";

const REASON_MESSAGE = {
  expired: SESSION_ENDED_MESSAGE,
  // The user chose to log out; nothing to explain.
  signedOut: null,
  // The session is fine but /me failed after its retries (network or 5xx).
  unavailable: GENERIC_MESSAGE,
} as const;

/** A page, not a dialog (K27): nothing behind it to close or dismiss. */
const LoginPage = () => {
  const auth = useAuth();
  const location = useLocation();
  const [state, formAction, isPending] = useLogin();

  if (auth.status === "authenticated") {
    return <Navigate to={returnToFromState(location.state)} replace />;
  }
  const notice = auth.status === "anonymous" && auth.reason ? REASON_MESSAGE[auth.reason] : null;
  const message = state.error ?? notice;

  return (
    <main className={styles.page}>
      <PageHeader
        className={styles.header}
        title={LOGIN_TEXT.title}
        description={LOGIN_TEXT.description}
        size="md"
      />
      <Form action={formAction} error={message}>
        <TextField
          label={LOGIN_TEXT.emailLabel}
          name="email"
          type="email"
          autoComplete="username"
          defaultValue={state.email}
          required
        />
        <TextField
          label={LOGIN_TEXT.passwordLabel}
          name="password"
          type="password"
          autoComplete="current-password"
          required
        />
        <Button className={styles.submit} variant="primary" type="submit" disabled={isPending}>
          {isPending ? LOGIN_TEXT.submitting : LOGIN_TEXT.submit}
        </Button>
      </Form>
    </main>
  );
};

export default LoginPage;
