import { useId, type ComponentProps } from "react";
import styles from "@/shared/components/field.module.css";
import shared from "@/shared/components/shared.module.css";
import { cx } from "@/shared/utils/cx";

export type FieldSize = "md" | "sm";

const sizeClass: Record<FieldSize, string> = {
  md: styles.md,
  sm: styles.sm,
};

export interface TextFieldProps extends Omit<ComponentProps<"input">, "size"> {
  /** Visible label text, linked to the input. Always required, even when hidden. */
  label: string;
  /** Hides the label on screen; screen readers still read it. */
  hideLabel?: boolean;
  size?: FieldSize;
  /** A short rule under the field, linked to the input as its description. */
  hint?: string;
}

/** A labelled text input. `className` styles the wrapper; other props go to the input. */
export const TextField = ({
  label,
  hideLabel = false,
  size = "md",
  hint,
  id,
  className,
  "aria-describedby": describedBy,
  ...rest
}: TextFieldProps) => {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const hintId = `${inputId}-hint`;
  return (
    <div className={cx(styles.field, className)}>
      <label htmlFor={inputId} className={cx(styles.label, hideLabel && shared.visuallyHidden)}>
        {label}
      </label>
      <input
        id={inputId}
        className={cx(styles.control, sizeClass[size])}
        aria-describedby={cx(describedBy, hint && hintId) || undefined}
        {...rest}
      />
      {hint && (
        <p id={hintId} className={shared.mutedText}>
          {hint}
        </p>
      )}
    </div>
  );
};
