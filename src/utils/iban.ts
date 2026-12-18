/** Strips whitespace and normalizes an IBAN to uppercase canonical form for clipboard copy. */
export function normalizeIban(iban: string): string {
  return iban.replace(/\s+/g, '').toUpperCase();
}

/** Formats an IBAN in 4-character groups (`NL91 ABNA 0417 1643 00`) for visual scanning. */
export function formatIban(iban: string): string {
  const clean = normalizeIban(iban);
  if (!clean) return '';
  return clean.replace(/(.{4})(?=.)/g, '$1 ');
}

/** Masks the middle of an IBAN (`NL91 •••• •••• ••43 00`) for Privacy / Redact Mode. */
export function redactIban(iban: string): string {
  const clean = normalizeIban(iban);
  if (clean.length <= 8) {
    return '•••• ••••';
  }
  const head = clean.slice(0, 4);
  const tail = clean.slice(-4);
  const middleLen = clean.length - 8;
  const masked = `${head}${'•'.repeat(middleLen)}${tail}`;
  return masked.replace(/(.{4})(?=.)/g, '$1 ');
}

/** Short IBAN tail preview for compact header dropdown (`NL91···4300`). */
export function formatIbanShort(iban: string): string {
  const clean = normalizeIban(iban);
  if (clean.length <= 8) return clean;
  return `${clean.slice(0, 4)}···${clean.slice(-4)}`;
}
