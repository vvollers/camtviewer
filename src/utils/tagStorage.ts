import { sanitizeExternalPdfUrl } from '@/domain/camt053';

export const TAG_STORAGE_KEY = 'camtviewer:tags:v1';

export const TAG_COLORS = [
  'blue',
  'emerald',
  'amber',
  'rose',
  'violet',
  'cyan',
  'teal',
  'slate',
] as const;

export type TagColorToken = (typeof TAG_COLORS)[number];

export interface TagDefinition {
  readonly id: string;
  readonly name: string;
  readonly color: TagColorToken;
  readonly createdAt: string;
}

export interface TagStoreSnapshotV1 {
  readonly version: 1;
  readonly tags: Record<string, TagDefinition>;
  /** Opaque entry fingerprint hash -> sorted unique tag IDs. */
  readonly assignments: Record<string, readonly string[]>;
  /** Opaque entry fingerprint hash -> validated external PDF URL (`http://` or `https://`). */
  readonly pdfLinks: Record<string, string>;
}

export interface TagStorageAdapter {
  read(): TagStoreSnapshotV1;
  write(snapshot: TagStoreSnapshotV1): boolean;
  clear(): void;
}

export function createEmptyTagSnapshot(): TagStoreSnapshotV1 {
  return {
    version: 1,
    tags: {},
    assignments: {},
    pdfLinks: {},
  };
}

function isTagColorToken(value: unknown): value is TagColorToken {
  return typeof value === 'string' && (TAG_COLORS as readonly string[]).includes(value);
}

/**
 * Validates and sanitizes an untrusted parsed JSON object into a clean v1 snapshot.
 * Strips invalid records and removes dangling tag references.
 */
export function sanitizeTagSnapshot(raw: unknown): TagStoreSnapshotV1 {
  if (!raw || typeof raw !== 'object') return createEmptyTagSnapshot();
  const obj = raw as Record<string, unknown>;
  if (obj.version !== 1) return createEmptyTagSnapshot();

  const cleanTags: Record<string, TagDefinition> = {};
  if (obj.tags && typeof obj.tags === 'object' && !Array.isArray(obj.tags)) {
    for (const [key, item] of Object.entries(obj.tags as Record<string, unknown>)) {
      if (!item || typeof item !== 'object') continue;
      const rec = item as Record<string, unknown>;
      const id = typeof rec.id === 'string' && rec.id.trim() ? rec.id.trim() : key.trim();
      const name = typeof rec.name === 'string' ? rec.name.trim() : '';
      if (!id || !name) continue;
      const color: TagColorToken = isTagColorToken(rec.color) ? rec.color : 'blue';
      const createdAt =
        typeof rec.createdAt === 'string' && rec.createdAt
          ? rec.createdAt
          : new Date().toISOString();
      cleanTags[id] = Object.freeze({ id, name, color, createdAt });
    }
  }

  const cleanAssignments: Record<string, readonly string[]> = {};
  if (obj.assignments && typeof obj.assignments === 'object' && !Array.isArray(obj.assignments)) {
    for (const [fp, list] of Object.entries(obj.assignments as Record<string, unknown>)) {
      if (!fp || !Array.isArray(list)) continue;
      const validIds = Array.from(
        new Set(
          list.filter((tagId): tagId is string => typeof tagId === 'string' && tagId in cleanTags),
        ),
      ).sort();
      if (validIds.length > 0) {
        cleanAssignments[fp] = Object.freeze(validIds);
      }
    }
  }

  const cleanPdfLinks: Record<string, string> = {};
  if (obj.pdfLinks && typeof obj.pdfLinks === 'object' && !Array.isArray(obj.pdfLinks)) {
    for (const [fp, rawUrl] of Object.entries(obj.pdfLinks as Record<string, unknown>)) {
      if (!fp) continue;
      const cleanUrl = sanitizeExternalPdfUrl(rawUrl);
      if (cleanUrl) {
        cleanPdfLinks[fp] = cleanUrl;
      }
    }
  }

  return {
    version: 1,
    tags: cleanTags,
    assignments: cleanAssignments,
    pdfLinks: cleanPdfLinks,
  };
}

export function parseTagsSnapshotJson(rawJson: string | null): TagStoreSnapshotV1 {
  if (!rawJson) return createEmptyTagSnapshot();
  try {
    return sanitizeTagSnapshot(JSON.parse(rawJson));
  } catch {
    return createEmptyTagSnapshot();
  }
}

export const localStorageTagStorage: TagStorageAdapter = {
  read(): TagStoreSnapshotV1 {
    try {
      if (typeof localStorage === 'undefined') return createEmptyTagSnapshot();
      return parseTagsSnapshotJson(localStorage.getItem(TAG_STORAGE_KEY));
    } catch {
      return createEmptyTagSnapshot();
    }
  },

  write(snapshot: TagStoreSnapshotV1): boolean {
    try {
      if (typeof localStorage === 'undefined') return false;
      localStorage.setItem(TAG_STORAGE_KEY, JSON.stringify(snapshot));
      return true;
    } catch {
      return false;
    }
  },

  clear(): void {
    try {
      if (typeof localStorage === 'undefined') return;
      localStorage.removeItem(TAG_STORAGE_KEY);
    } catch {
      // Ignore storage errors in restricted environments
    }
  },
};
