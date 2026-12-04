import type { EventFilters as Filters } from "../api/eventsApi";
import { isSeverity, type Severity } from "../../../api/types";
import { Badge } from "../../../components/ui/Badge";
import { Button } from "../../../components/ui/Button";
import { Select } from "../../../components/ui/Select";
import { TextField } from "../../../components/ui/TextField";
import { SEARCH_MAX } from "../hooks/eventQuery";
import styles from "./EventFilters.module.css";

interface EventFiltersProps {
  filters: Filters;
  searchText: string;
  onSearchTextChange: (text: string) => void;
  onSeverityChange: (severity: Severity | undefined) => void;
  onClearTag: () => void;
}

/** Search, severity and the active tag of the events list (F3, F4). */
export function EventFilters({ filters, searchText, onSearchTextChange, onSeverityChange, onClearTag }: EventFiltersProps) {
  return (
    <>
      <div className={styles.toolbar}>
        <TextField
          label="Search events"
          hideLabel
          type="search"
          placeholder="Search events..."
          maxLength={SEARCH_MAX}
          value={searchText}
          onChange={(e) => onSearchTextChange(e.target.value)}
          className={styles.search}
        />
        <Select
          label="Severity"
          hideLabel
          value={filters.severity ?? "ALL"}
          onChange={(e) => onSeverityChange(isSeverity(e.target.value) ? e.target.value : undefined)}
          className={styles.severity}
        >
          <option value="ALL">All Severities</option>
          <option value="HIGH">High</option>
          <option value="MEDIUM">Medium</option>
          <option value="LOW">Low</option>
        </Select>
      </div>

      {filters.tag && (
        <p className={styles.activeTag}>
          Tag: <Badge>{filters.tag}</Badge>
          <Button size="sm" onClick={onClearTag}>
            Clear tag
          </Button>
        </p>
      )}
    </>
  );
}
