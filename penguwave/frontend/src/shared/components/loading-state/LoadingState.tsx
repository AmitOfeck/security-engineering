import type { ComponentProps } from "react";
import shared from "@/shared/components/shared.module.css";
import { cx } from "@/shared/utils/cx";

export type LoadingStateProps = ComponentProps<"p">;

/** Shown while data loads (F10). Announced politely; the text defaults to "Loading…". */
export const LoadingState = ({ className, children = "Loading…", ...rest }: LoadingStateProps) => (
  <p role="status" className={cx(shared.statusText, className)} {...rest}>
    {children}
  </p>
);
