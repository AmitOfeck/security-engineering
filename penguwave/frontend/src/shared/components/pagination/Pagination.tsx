import { Button } from "@/shared/components/button";
import shared from "@/shared/components/shared.module.css";
import { cx } from "@/shared/utils/cx";

export interface PaginationProps {
  /** The current page, from 1. */
  page: number;
  /** How many items there are in all. */
  total: number;
  pageSize: number;
  onPageChange: (page: number) => void;
  className?: string;
}

/** "Page p of n" with Previous and Next (D-11, D-129). */
export const Pagination = ({ page, total, pageSize, onPageChange, className }: PaginationProps) => {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  return (
    <nav aria-label="Pagination" className={cx(shared.inlineRow, className)}>
      <Button size="sm" disabled={page <= 1} onClick={() => onPageChange(page - 1)}>
        Previous
      </Button>
      <span>
        Page {page} of {pages}
      </span>
      <Button size="sm" disabled={page >= pages} onClick={() => onPageChange(page + 1)}>
        Next
      </Button>
    </nav>
  );
};
