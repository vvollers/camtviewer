const ISO_DATE_REGEX = /^(\d{4})-(\d{2})-(\d{2})/;

/**
 * Extracts an unambiguous ISO `YYYY-MM-DD` date without timezone shifting.
 * Never passes bare dates through `new Date(...).toLocaleDateString()`.
 */
export function formatIsoDate(input?: string): string {
  if (!input) return '';
  const match = ISO_DATE_REGEX.exec(input.trim());
  if (!match) return input.trim();
  return `${match[1]}-${match[2]}-${match[3]}`;
}

/** Returns `YYYY-MM` month key from an ISO date string, or empty string. */
export function extractIsoMonth(input?: string): string {
  const iso = formatIsoDate(input);
  return iso.length >= 7 ? iso.slice(0, 7) : '';
}

/** Returns `YYYY` year key from an ISO date string, or empty string. */
export function extractIsoYear(input?: string): string {
  const iso = formatIsoDate(input);
  return iso.length >= 4 ? iso.slice(0, 4) : '';
}

/** Formats a period span (`2026-12-01 – 2026-12-03` or single day `2026-12-01`). */
export function formatDateRange(from?: string, to?: string): string {
  const start = formatIsoDate(from);
  const end = formatIsoDate(to);
  if (start && end) {
    return start === end ? start : `${start} – ${end}`;
  }
  return start || end || '';
}
