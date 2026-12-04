import type { ReactNode } from "react";
import { cx } from "@/shared/utils/cx";
import shared from "@/shared/components/shared.module.css";
import styles from "./PageHeader.module.css";

export type PageHeaderSize = "lg" | "md" | "sm" | "display";

const sizeClass: Record<PageHeaderSize, string> = {
  lg: styles.lg,
  md: styles.md,
  sm: styles.sm,
  display: styles.display,
};

export interface PageHeaderProps {
  /** The page's one <h1>. */
  title: string;
  /** A short line under the title. */
  description?: string;
  /** Buttons on the right of the title. */
  actions?: ReactNode;
  /** `lg` for list pages, `md` for a card, `sm` for a record, `display` for the 404. */
  size?: PageHeaderSize;
  /** Places the header; the look comes from here (D-127). */
  className?: string;
}

/** Every page's title, with an optional description and actions (D-127). */
export const PageHeader = ({ title, description, actions, size = "lg", className }: PageHeaderProps) => (
  <header className={cx(styles.header, className)}>
    <div>
      <h1 className={cx(styles.title, sizeClass[size])}>{title}</h1>
      {description && <p className={cx(shared.mutedText, styles.description)}>{description}</p>}
    </div>
    {actions && <div className={shared.buttonRow}>{actions}</div>}
  </header>
);
