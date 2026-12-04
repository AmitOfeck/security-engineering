import { Navigate, useLocation } from "react-router-dom";
import { Button } from "../components/ui/Button";
import { TextField } from "../components/ui/TextField";
import styles from "./LoginPage.module.css";
import { returnToFromState } from "./returnTo";
import { useAuth } from "./useAuth";
import { useLogin } from "./useLogin";

/** A page, not a dialog (K27): nothing behind it to close or dismiss. */
export default function LoginPage() {
  const auth = useAuth();
  const location = useLocation();
  const [state, formAction, isPending] = useLogin();

  if (auth.status === "authenticated") {
    return <Navigate to={returnToFromState(location.state)} replace />;
  }

  return (
    <main className={styles.page}>
      <h1 className={styles.title}>Sign in</h1>
      <p className={styles.lead}>Enter your credentials to access PenguWave</p>
      <form action={formAction}>
        {state.error && (
          <p role="alert" className={styles.error}>
            {state.error}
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
}
