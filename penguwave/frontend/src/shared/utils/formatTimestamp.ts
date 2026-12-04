/**
 * Formats an API timestamp as `YYYY-MM-DD HH:MM:SS UTC`. Analysts compare
 * events across time zones, so every timestamp in the app is shown in UTC,
 * never in the browser's zone. A value that is not a date is shown as it is.
 */
export const formatTimestamp = (value: string): string => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return value;
  }
  return `${date.toISOString().slice(0, 19).replace("T", " ")} UTC`;
};
