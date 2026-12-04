import type { ComponentProps } from "react";
import { cx } from "@/shared/utils/cx";
import styles from "./Form.module.css";

export interface FormProps extends ComponentProps<"form"> {
  /** A heading above the fields, for a form inside a page. */
  title?: string;
  /** The text to show when submitting failed, already mapped for users. */
  error?: string | null;
}

/**
 * Every form (D-128): stacks its fields, shows an optional title, and announces
 * the submit error as text in one place. Other props go to the <form>.
 */
export const Form = ({ title, error, className, children, ...rest }: FormProps) => (
  <form className={cx(styles.form, className)} {...rest}>
    {title && <h2 className={styles.title}>{title}</h2>}
    {error && (
      <p role="alert" className={styles.error}>
        {error}
      </p>
    )}
    {children}
  </form>
);
