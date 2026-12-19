import { decodeXmlBuffer } from './encoding';
import type {
  CamtDocument,
  EmbeddedTagAssignment,
  EmbeddedTagBundle,
  EmbeddedTagDef,
} from './types';

export const CAMT_VIEWER_TAGS_NS = 'urn:camtviewer:tags:v1';
export const CAMT_VIEWER_TAGS_PLC = '/Document/BkToCstmrStmt';
const MAX_TAG_NAME_LENGTH = 40;
const MAX_PDF_URL_LENGTH = 2048;

/**
 * Validates and normalizes an external PDF URL.
 * Allows only `http:` and `https:` URLs to prevent `javascript:` / `data:` / `file:` injection.
 */
export function sanitizeExternalPdfUrl(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > MAX_PDF_URL_LENGTH) return undefined;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return undefined;
    }
    if (!parsed.hostname) return undefined;
    return parsed.href;
  } catch {
    return undefined;
  }
}

/** Extracts a readable decoded file name (or host) from a validated PDF URL. */
export function extractPdfDisplayName(url: string): string {
  try {
    const parsed = new URL(url);
    const segments = parsed.pathname.split('/').filter(Boolean);
    const last = segments[segments.length - 1];
    if (last) {
      try {
        return decodeURIComponent(last);
      } catch {
        return last;
      }
    }
    return parsed.hostname || url;
  } catch {
    return url;
  }
}

function firstDirectChild(
  parent: Element | null | undefined,
  localName: string,
): Element | undefined {
  if (!parent) return undefined;
  for (let i = 0; i < parent.children.length; i += 1) {
    const child = parent.children[i];
    if (child && child.localName === localName) {
      return child;
    }
  }
  return undefined;
}

function directChildren(parent: Element | null | undefined, localName: string): Element[] {
  if (!parent) return [];
  const out: Element[] = [];
  for (let i = 0; i < parent.children.length; i += 1) {
    const child = parent.children[i];
    if (child && child.localName === localName) {
      out.push(child);
    }
  }
  return out;
}

function findCamtViewerTagsElement(bkToCstmrStmt: Element): {
  splmtryEl: Element;
  tagsEl: Element;
} | null {
  for (const splmtryEl of directChildren(bkToCstmrStmt, 'SplmtryData')) {
    const envlpEl = firstDirectChild(splmtryEl, 'Envlp');
    if (!envlpEl) continue;
    for (let i = 0; i < envlpEl.children.length; i += 1) {
      const child = envlpEl.children[i];
      if (
        child &&
        child.localName === 'CamtViewerTags' &&
        (child.namespaceURI === CAMT_VIEWER_TAGS_NS || !child.namespaceURI)
      ) {
        return { splmtryEl, tagsEl: child };
      }
    }
  }
  return null;
}

/**
 * Extracts sanitized embedded tag metadata from `<BkToCstmrStmt>/<SplmtryData>/<Envlp>/<CamtViewerTags>`,
 * if present in the parsed CAMT.053 XML document.
 */
export function parseEmbeddedTagsFromBkToCstmrStmt(
  bkToCstmrStmt: Element,
): EmbeddedTagBundle | undefined {
  const found = findCamtViewerTagsElement(bkToCstmrStmt);
  if (!found) return undefined;

  const { tagsEl } = found;
  const tagMap = new Map<string, EmbeddedTagDef>();

  for (const tagEl of directChildren(tagsEl, 'Tag')) {
    const id = tagEl.getAttribute('id')?.trim();
    const rawName = tagEl.getAttribute('name')?.trim();
    if (!id || !rawName) continue;
    const name = rawName.slice(0, MAX_TAG_NAME_LENGTH);
    const color = tagEl.getAttribute('color')?.trim() || undefined;
    if (!tagMap.has(id)) {
      tagMap.set(id, Object.freeze({ id, name, color }));
    }
  }

  const assignments: EmbeddedTagAssignment[] = [];
  for (const entryEl of directChildren(tagsEl, 'Entry')) {
    const fingerprint = entryEl.getAttribute('fp')?.trim() ?? '';
    const stmtRaw = entryEl.getAttribute('stmt');
    const ntryRaw = entryEl.getAttribute('ntry');
    const stmtIndex =
      stmtRaw !== null && /^\d+$/.test(stmtRaw) ? Number.parseInt(stmtRaw, 10) : undefined;
    const ntryIndex =
      ntryRaw !== null && /^\d+$/.test(ntryRaw) ? Number.parseInt(ntryRaw, 10) : undefined;

    const tagIds = Array.from(
      new Set(
        directChildren(entryEl, 'TagRef')
          .map((refEl) => refEl.getAttribute('id')?.trim() ?? '')
          .filter((id) => Boolean(id) && tagMap.has(id)),
      ),
    );
    const pdfUrl = sanitizeExternalPdfUrl(entryEl.getAttribute('pdfUrl'));

    if (
      (fingerprint || (stmtIndex !== undefined && ntryIndex !== undefined)) &&
      (tagIds.length > 0 || Boolean(pdfUrl))
    ) {
      assignments.push(
        Object.freeze({
          fingerprint,
          stmtIndex,
          ntryIndex,
          tagIds: Object.freeze(tagIds),
          ...(pdfUrl ? { pdfUrl } : {}),
        }),
      );
    }
  }

  if (tagMap.size === 0 && assignments.length === 0) {
    return undefined;
  }

  return Object.freeze({
    version: 1,
    tags: Object.freeze(Array.from(tagMap.values())),
    assignments: Object.freeze(assignments),
  });
}

export interface ExportTaggedXmlInput {
  readonly originalBuffer: ArrayBuffer;
  readonly document: CamtDocument;
  readonly tags: readonly EmbeddedTagDef[];
  /** Map from entry fingerprint -> assigned tag IDs. */
  readonly assignmentsByFingerprint: Readonly<Record<string, readonly string[]>>;
  /** Optional map from entry fingerprint -> external PDF URL (`http://` or `https://`). */
  readonly pdfLinksByFingerprint?: Readonly<Record<string, string>>;
}

/**
 * Generates an ISO 20022 CAMT.053 UTF-8 XML string preserving all original statement elements
 * verbatim while embedding (or replacing) a `<SplmtryData>` block carrying tag definitions and
 * assignments for entries belonging to `input.document`.
 */
export function buildTaggedCamt053Xml(input: ExportTaggedXmlInput): string {
  const decoded = decodeXmlBuffer(input.originalBuffer);
  const doc = new DOMParser().parseFromString(decoded.text, 'application/xml');
  const parserErr = doc.getElementsByTagName('parsererror')[0];
  if (parserErr) {
    throw new Error('Cannot export tags: original XML could not be parsed.');
  }

  const root = doc.documentElement;
  const camtNs = root.namespaceURI;
  const bkToCstmrStmt =
    root.localName === 'BkToCstmrStmt' ? root : firstDirectChild(root, 'BkToCstmrStmt');
  if (!bkToCstmrStmt) {
    throw new Error('Cannot export tags: missing <BkToCstmrStmt> root element.');
  }

  // Idempotent: remove any previous CamtViewerTags <SplmtryData> block(s)
  for (const splmtryEl of directChildren(bkToCstmrStmt, 'SplmtryData')) {
    const envlpEl = firstDirectChild(splmtryEl, 'Envlp');
    const hasOurPayload =
      envlpEl &&
      Array.from(envlpEl.children).some(
        (child) =>
          child.localName === 'CamtViewerTags' &&
          (child.namespaceURI === CAMT_VIEWER_TAGS_NS || !child.namespaceURI),
      );
    if (hasOurPayload) {
      bkToCstmrStmt.removeChild(splmtryEl);
    }
  }

  const validTagIds = new Set(input.tags.map((t) => t.id));

  // Collect assignments and/or PDF links strictly for entries belonging to this document
  const entryAssignments: Array<{
    fingerprint: string;
    stmtIndex: number;
    ntryIndex: number;
    tagIds: readonly string[];
    pdfUrl?: string;
  }> = [];

  input.document.statements.forEach((stmt, stmtIndex) => {
    stmt.entries.forEach((entry, ntryIndex) => {
      const assigned = input.assignmentsByFingerprint[entry.fingerprint];
      const validAssigned =
        assigned && assigned.length > 0
          ? Array.from(new Set(assigned.filter((id) => validTagIds.has(id)))).sort()
          : [];
      const pdfUrl = sanitizeExternalPdfUrl(input.pdfLinksByFingerprint?.[entry.fingerprint]);
      if (validAssigned.length > 0 || pdfUrl) {
        entryAssignments.push({
          fingerprint: entry.fingerprint,
          stmtIndex,
          ntryIndex,
          tagIds: validAssigned,
          pdfUrl,
        });
      }
    });
  });

  if (input.tags.length > 0 || entryAssignments.length > 0) {
    const createCamtEl = (localName: string): Element =>
      camtNs ? doc.createElementNS(camtNs, localName) : doc.createElement(localName);
    const createTagEl = (localName: string): Element =>
      doc.createElementNS(CAMT_VIEWER_TAGS_NS, localName);

    const splmtryEl = createCamtEl('SplmtryData');
    const plcEl = createCamtEl('PlcAndNm');
    plcEl.textContent = CAMT_VIEWER_TAGS_PLC;
    const envlpEl = createCamtEl('Envlp');

    const payloadEl = createTagEl('CamtViewerTags');
    payloadEl.setAttribute('version', '1');

    for (const tag of input.tags) {
      const tagEl = createTagEl('Tag');
      tagEl.setAttribute('id', tag.id);
      tagEl.setAttribute('name', tag.name);
      if (tag.color) {
        tagEl.setAttribute('color', tag.color);
      }
      payloadEl.appendChild(tagEl);
    }

    for (const item of entryAssignments) {
      const entryEl = createTagEl('Entry');
      entryEl.setAttribute('fp', item.fingerprint);
      entryEl.setAttribute('stmt', String(item.stmtIndex));
      entryEl.setAttribute('ntry', String(item.ntryIndex));
      if (item.pdfUrl) {
        entryEl.setAttribute('pdfUrl', item.pdfUrl);
      }
      for (const tagId of item.tagIds) {
        const refEl = createTagEl('TagRef');
        refEl.setAttribute('id', tagId);
        entryEl.appendChild(refEl);
      }
      payloadEl.appendChild(entryEl);
    }

    envlpEl.appendChild(payloadEl);
    splmtryEl.appendChild(plcEl);
    splmtryEl.appendChild(envlpEl);
    bkToCstmrStmt.appendChild(doc.createTextNode('\n    '));
    bkToCstmrStmt.appendChild(splmtryEl);
    bkToCstmrStmt.appendChild(doc.createTextNode('\n  '));
  }

  let serialized = new XMLSerializer().serializeToString(doc);
  // Normalize XML declaration to UTF-8 (handles originally ISO-8859-1 files safely)
  if (/^\s*<\?xml\b[^>]*\?>/i.test(serialized)) {
    serialized = serialized.replace(
      /^\s*<\?xml\b[^>]*\?>/i,
      '<?xml version="1.0" encoding="UTF-8"?>',
    );
  } else {
    serialized = `<?xml version="1.0" encoding="UTF-8"?>\n${serialized}`;
  }

  return serialized;
}

/** Suggests a clean export filename (e.g. `statement.xml` -> `statement-tagged.xml`). */
export function buildTaggedExportFileName(originalFileName: string): string {
  const trimmed = originalFileName.trim() || 'camt053-statement.xml';
  if (/-tagged\.xml$/i.test(trimmed)) return trimmed;
  if (/\.xml$/i.test(trimmed)) {
    return trimmed.replace(/\.xml$/i, '-tagged.xml');
  }
  return `${trimmed}-tagged.xml`;
}
