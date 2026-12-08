// Raw header handling. The raw message can be 25 MB of base64 attachments, so the
// header block is cut with indexOf before any regular expression runs (D-30).

export type Header = { name: string; value: string };

/** Everything before the first blank line (CRLF or LF). */
export function cutHeaderBlock(raw: string): string {
  const crlf = raw.indexOf('\r\n\r\n');
  const lf = raw.indexOf('\n\n');
  const ends = [crlf, lf].filter((i) => i >= 0);
  return ends.length === 0 ? raw : raw.slice(0, Math.min(...ends));
}

/** Unfolds continuation lines and returns every header in order, keeping repeated copies. */
export function parseHeaders(block: string): Header[] {
  const unfolded = block.replace(/\r?\n[ \t]+/g, ' ');
  const headers: Header[] = [];
  for (const line of unfolded.split(/\r?\n/)) {
    const colon = line.indexOf(':');
    if (colon <= 0) continue;
    headers.push({ name: line.slice(0, colon).trim(), value: line.slice(colon + 1).trim() });
  }
  return headers;
}

/** The first (topmost) header with this exact name, case-insensitive. */
export function topmost(headers: Header[], name: string): Header | undefined {
  const wanted = name.toLowerCase();
  return headers.find((h) => h.name.toLowerCase() === wanted);
}
