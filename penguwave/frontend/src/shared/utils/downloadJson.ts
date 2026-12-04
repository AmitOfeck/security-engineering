/**
 * Saves `data` as a JSON file. The data is serialised, never interpreted,
 * and the object URL is revoked once the click has been handled, or the
 * download can fail.
 */
export const downloadJson = (data: unknown, filename: string): void => {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 0);
};
