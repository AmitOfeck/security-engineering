import { Fragment } from "react";
import { cx } from "@/shared/utils/cx";
import type { DetailListProps } from "./types";
import styles from "./DetailList.module.css";

/**
 * A record's properties as label–value pairs, driven by field definitions
 * (D-126). The page passes its fields and the item; the markup comes from here.
 */
export const DetailList = <T,>({ fields, item, className }: DetailListProps<T>) => (
  <dl className={cx(styles.list, className)}>
    {fields.map((field) => (
      <Fragment key={field.key}>
        <dt className={styles.label}>{field.label}</dt>
        <dd className={cx(styles.value, field.valueClassName)}>{field.renderValue(item)}</dd>
      </Fragment>
    ))}
  </dl>
);
