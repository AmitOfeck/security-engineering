import type { ComponentProps } from "react";
import styles from "./Table.module.css";
import shared from "@/shared/components/shared.module.css";
import { cx } from "@/shared/utils/cx";

export type TableDensity = "normal" | "compact";

const densityClass: Record<TableDensity, string> = {
  normal: styles.normal,
  compact: styles.compact,
};

export interface TableProps extends ComponentProps<"table"> {
  /** Names the table for screen readers. Always required, even when hidden. */
  caption: string;
  /** Hides the caption on screen; screen readers still read it. */
  hideCaption?: boolean;
  density?: TableDensity;
}

/** A data table. Pass <thead> and <tbody> as children. */
export const Table = ({
  caption,
  hideCaption = false,
  density = "normal",
  className,
  children,
  ...rest
}: TableProps) => {
  return (
    <table className={cx(styles.table, densityClass[density], className)} {...rest}>
      <caption className={cx(styles.caption, hideCaption && shared.visuallyHidden)}>
        {caption}
      </caption>
      {children}
    </table>
  );
};
