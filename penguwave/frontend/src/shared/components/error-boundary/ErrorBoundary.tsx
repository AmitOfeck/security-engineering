import { Component, type ReactNode } from "react";
import { Button } from "@/shared/components/button";
import styles from "./ErrorBoundary.module.css";

export const CRASH_MESSAGE = "Something went wrong on this page.";

interface ErrorBoundaryProps {
  children: ReactNode;
  /** Defaults to reloading the page. */
  onReload?: () => void;
}

/**
 * Catches errors thrown while rendering the children and shows a fixed
 * message with a Reload button (D-113). The error's text and stack are
 * never shown or logged: they can hold internal details. React keeps error
 * boundaries as class components.
 */
export class ErrorBoundary extends Component<ErrorBoundaryProps, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (!this.state.failed) {
      return this.props.children;
    }
    const reload = this.props.onReload ?? (() => window.location.reload());
    return (
      <div role="alert" className={styles.crash}>
        <p className={styles.message}>{CRASH_MESSAGE}</p>
        <Button variant="primary" onClick={reload}>
          Reload
        </Button>
      </div>
    );
  }
}
