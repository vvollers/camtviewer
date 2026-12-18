import type { ParseWarning } from './types';

export interface DecodedXmlBuffer {
  readonly text: string;
  readonly encoding: string;
  readonly warning?: ParseWarning;
}

const ENCODING_ATTR_PATTERN = /<\?xml[^>]*\bencoding\s*=\s*["']([^"']+)["']/i;

const ENCODING_ALIASES: Record<string, string> = {
  utf8: 'utf-8',
  'utf-8': 'utf-8',
  'iso-8859-1': 'windows-1252',
  'iso8859-1': 'windows-1252',
  'iso_8859-1': 'windows-1252',
  latin1: 'windows-1252',
  'latin-1': 'windows-1252',
  l1: 'windows-1252',
  'windows-1252': 'windows-1252',
  cp1252: 'windows-1252',
  'win-1252': 'windows-1252',
  'iso-8859-15': 'iso-8859-15',
  latin9: 'iso-8859-15',
  'utf-16': 'utf-16le',
  'utf-16le': 'utf-16le',
  'utf-16be': 'utf-16be',
};

function normalizeEncodingLabel(raw: string): string {
  const lower = raw.trim().toLowerCase();
  return ENCODING_ALIASES[lower] ?? lower;
}

/**
 * Detects BOM and `<?xml ... encoding="..."?>` before decoding raw file bytes.
 * Supports UTF-8, UTF-16LE/BE, ISO-8859-1, ISO-8859-15, and windows-1252.
 */
export function decodeXmlBuffer(buffer: ArrayBuffer): DecodedXmlBuffer {
  const bytes = new Uint8Array(buffer);

  // Check BOMs first
  if (bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) {
    return {
      text: new TextDecoder('utf-8').decode(bytes.subarray(3)),
      encoding: 'utf-8',
    };
  }
  if (bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xfe) {
    return {
      text: new TextDecoder('utf-16le').decode(bytes.subarray(2)),
      encoding: 'utf-16le',
    };
  }
  if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) {
    return {
      text: new TextDecoder('utf-16be').decode(bytes.subarray(2)),
      encoding: 'utf-16be',
    };
  }

  // Peek first 256 ASCII bytes for XML declaration encoding attribute
  const headerLen = Math.min(bytes.length, 256);
  let asciiHeader = '';
  for (let i = 0; i < headerLen; i += 1) {
    asciiHeader += String.fromCharCode(bytes[i]!);
  }

  const declaredMatch = ENCODING_ATTR_PATTERN.exec(asciiHeader);
  const declaredRaw = declaredMatch?.[1]?.trim();

  if (!declaredRaw) {
    return {
      text: new TextDecoder('utf-8').decode(bytes),
      encoding: 'utf-8',
    };
  }

  const normalized = normalizeEncodingLabel(declaredRaw);
  try {
    const decoder = new TextDecoder(normalized);
    return {
      text: decoder.decode(bytes),
      encoding: declaredRaw.toUpperCase(),
    };
  } catch {
    return {
      text: new TextDecoder('utf-8').decode(bytes),
      encoding: 'utf-8',
      warning: {
        code: 'UNKNOWN_ENCODING',
        message: `Unsupported XML encoding "${declaredRaw}"; fell back to UTF-8.`,
      },
    };
  }
}
