import { Navigate, useLocation } from "react-router-dom";
import { GENERIC_MESSAGE, SESSION_ENDED_MESSAGE } from "@/lib/api/errors";
import { Button } from "@/shared/components/button";
import { PageHeader } from "@/shared/components/page-header";
import { TextField } from "@/shared/components/text-field";
import styles from "./LoginPage.module.css";
import { returnToFromState, useAuth } from "@/lib/auth";
import { useLogin } from "@/pages/Login/hooks/useLogin";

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
        title="Sign in"
        description="Enter your credentials to access PenguWave"
        size="md"
      />
      <form action={formAction}>
        {message && (
          <p role="alert" className={styles.error}>
            {message}
          </p>
        )}
        <TextField
          className={styles.field}
          label="Email"
          name="email"
          type="email"
          autoComplete="username"
          defaultValue={state.email}
          required
        />
        <TextField
          className={styles.field}
          label="Password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
        />
        <Button className={styles.submit} variant="primary" type="submit" disabled={isPending}>
          {isPending ? "Signing in…" : "Sign in"}
        </Button>
      </form>
    </main>
  );
};

export default LoginPage;
