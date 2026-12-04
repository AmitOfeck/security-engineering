import type { EventFilters as Filters } from "@/pages/Events/api/eventsApi";
import type { Severity } from "@shared/types";
import { Badge } from "@/shared/components/badge";
import { Button } from "@/shared/components/button";
import { Select } from "@/shared/components/select";
import { TextField } from "@/shared/components/text-field";
import { SEARCH_MAX } from "@/pages/Events/hooks/eventQuery";
import { ALL_SEVERITIES, EVENTS_TEXT, SEVERITY_FILTER_OPTIONS } from "@/pages/Events/constants";
import styles from "./EventFilters.module.css";

interface EventFiltersProps {
  filters: Filters;
  searchText: string;
  onSearchTextChange: (text: string) => void;
  onSeverityChange: (severity: Severity | undefined) => void;
  onClearTag: () => void;
}

/** Search, severity and the active tag of the events list (F3, F4). */
export const EventFilters = ({ filters, searchText, onSearchTextChange, onSeverityChange, onClearTag }: EventFiltersProps) => {
  return (
    <>
      <div className={styles.toolbar}>
        <TextField
          label={EVENTS_TEXT.filters.search}
          hideLabel
          type="search"
          placeholder={EVENTS_TEXT.filters.searchPlaceholder}
          maxLength={SEARCH_MAX}
          value={searchText}
          onChange={(e) => onSearchTextChange(e.target.value)}
          className={styles.search}
        />
        <Select
          label={EVENTS_TEXT.filters.severity}
          hideLabel
          options={SEVERITY_FILTER_OPTIONS}
          value={filters.severity ?? ALL_SEVERITIES}
          onValueChange={(value) => onSeverityChange(value === ALL_SEVERITIES ? undefined : value)}
          className={styles.severity}
        />
      </div>

      {filters.tag && (
        <p className={styles.activeTag}>
          {EVENTS_TEXT.filters.tag} <Badge>{filters.tag}</Badge>
          <Button size="sm" onClick={onClearTag}>
            {EVENTS_TEXT.filters.clearTag}
          </Button>
        </p>
      )}
    </>
  );
};
