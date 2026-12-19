import { computed, ref, shallowRef } from 'vue';
import { defineStore } from 'pinia';
import { sanitizeExternalPdfUrl, type CamtDocument } from '@/domain/camt053';
import {
  TAG_COLORS,
  localStorageTagStorage,
  type TagColorToken,
  type TagDefinition,
  type TagStorageAdapter,
  type TagStoreSnapshotV1,
} from '@/utils/tagStorage';

export type TagFilterMode = 'any' | 'all' | 'exclude';
export type TagFilterSpecial = 'none' | 'untagged' | 'tagged';
export type TriStateStatus = 'all' | 'some' | 'none';

export interface TagTriStateInfo {
  readonly state: TriStateStatus;
  readonly count: number;
  readonly total: number;
}

export interface TagUndoToast {
  readonly id: number;
  readonly message: string;
  readonly canUndo: boolean;
}

interface TagUndoEntry {
  readonly label: string;
  readonly prevTags: Record<string, TagDefinition>;
  readonly prevAssignments: Record<string, readonly string[]>;
  readonly prevPdfLinks: Record<string, string>;
}

const MAX_UNDO_HISTORY = 10;
const EMPTY_STRING_ARRAY: readonly string[] = Object.freeze([]);
const EMPTY_TAG_LIST: readonly TagDefinition[] = Object.freeze([]);

let activeTagStorage: TagStorageAdapter = localStorageTagStorage;
let tagSeq = 0;
let toastSeq = 0;

/** Test seam for injecting a custom storage double. */
export function setTagStorageForTesting(adapter: TagStorageAdapter): void {
  activeTagStorage = adapter;
}

function generateTagId(name: string, existing: Record<string, TagDefinition>): string {
  const baseSlug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 28);
  const prefix = baseSlug || 'tag';
  if (!(prefix in existing)) return prefix;
  for (let i = 2; i < 1000; i += 1) {
    const candidate = `${prefix}-${i}`;
    if (!(candidate in existing)) return candidate;
  }
  tagSeq += 1;
  return `${prefix}-${Date.now().toString(36)}-${tagSeq}`;
}

export const useTagsStore = defineStore('tags', () => {
  const initial = activeTagStorage.read();

  const tagsMap = shallowRef<Record<string, TagDefinition>>(initial.tags);
  const assignments = shallowRef<Record<string, readonly string[]>>(initial.assignments);
  const pdfLinks = shallowRef<Record<string, string>>(initial.pdfLinks);
  const tagsVersion = ref(0);
  const assignmentsVersion = ref(0);
  const pdfLinksVersion = ref(0);
  const lastPdfChangedFingerprints = shallowRef<readonly string[] | null>(null);
  const mutationVersion = ref(0);
  const storageWarning = ref<string | null>(null);

  const undoStack = shallowRef<readonly TagUndoEntry[]>([]);
  const lastToast = ref<TagUndoToast | null>(null);

  // Filter state shared by Left Tag Rail & LedgerGrid
  const filterMode = ref<TagFilterMode>('any');
  const filterSpecial = ref<TagFilterSpecial>('none');
  const activeFilterTagIds = ref<readonly string[]>([]);

  const tagList = computed<readonly TagDefinition[]>(() =>
    Object.values(tagsMap.value).sort((a, b) =>
      a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }),
    ),
  );

  const hasTagFilter = computed(
    () => filterSpecial.value !== 'none' || activeFilterTagIds.value.length > 0,
  );

  const canUndo = computed(() => undoStack.value.length > 0);

  function persistCurrent(): void {
    const snapshot: TagStoreSnapshotV1 = {
      version: 1,
      tags: tagsMap.value,
      assignments: assignments.value,
      pdfLinks: pdfLinks.value,
    };
    const ok = activeTagStorage.write(snapshot);
    storageWarning.value = ok
      ? null
      : 'Could not save tags to browser localStorage (storage quota or privacy settings).';
  }

  function pushUndo(label: string): void {
    const entry: TagUndoEntry = {
      label,
      prevTags: { ...tagsMap.value },
      prevAssignments: { ...assignments.value },
      prevPdfLinks: { ...pdfLinks.value },
    };
    const next = [...undoStack.value, entry];
    undoStack.value = next.length > MAX_UNDO_HISTORY ? next.slice(-MAX_UNDO_HISTORY) : next;
  }

  function emitToast(message: string, allowUndo = true): void {
    toastSeq += 1;
    lastToast.value = {
      id: toastSeq,
      message,
      canUndo: allowUndo && undoStack.value.length > 0,
    };
  }

  function dismissToast(): void {
    lastToast.value = null;
  }

  function pickNextColor(): TagColorToken {
    const counts = new Map<TagColorToken, number>();
    for (const color of TAG_COLORS) counts.set(color, 0);
    for (const tag of Object.values(tagsMap.value)) {
      counts.set(tag.color, (counts.get(tag.color) ?? 0) + 1);
    }
    let best: TagColorToken = TAG_COLORS[0];
    let minCount = Number.POSITIVE_INFINITY;
    for (const color of TAG_COLORS) {
      const c = counts.get(color) ?? 0;
      if (c < minCount) {
        minCount = c;
        best = color;
      }
    }
    return best;
  }

  function findTagByName(name: string): TagDefinition | undefined {
    const normalized = name.trim().toLowerCase();
    if (!normalized) return undefined;
    return Object.values(tagsMap.value).find((t) => t.name.toLowerCase() === normalized);
  }

  function getTag(tagId: string): TagDefinition | undefined {
    return tagsMap.value[tagId];
  }

  function getEntryTagIds(fingerprint: string): readonly string[] {
    return assignments.value[fingerprint] ?? EMPTY_STRING_ARRAY;
  }

  function getPdfLink(fingerprint: string): string | undefined {
    return pdfLinks.value[fingerprint];
  }

  function hasPdfLink(fingerprint: string): boolean {
    return Boolean(pdfLinks.value[fingerprint]);
  }

  function setPdfLink(
    fingerprint: string,
    rawUrl: string,
  ): { ok: true; url: string } | { ok: false; error: string } {
    if (!fingerprint) {
      return { ok: false, error: 'Missing transaction fingerprint.' };
    }
    const cleanUrl = sanitizeExternalPdfUrl(rawUrl);
    if (!cleanUrl) {
      return { ok: false, error: 'Enter a valid http:// or https:// URL.' };
    }
    if (pdfLinks.value[fingerprint] === cleanUrl) {
      return { ok: true, url: cleanUrl };
    }
    const hadExisting = Boolean(pdfLinks.value[fingerprint]);
    const label = hadExisting ? 'Updated linked PDF URL' : 'Linked external PDF to record';
    pushUndo(label);
    pdfLinks.value = {
      ...pdfLinks.value,
      [fingerprint]: cleanUrl,
    };
    lastPdfChangedFingerprints.value = [fingerprint];
    pdfLinksVersion.value += 1;
    mutationVersion.value += 1;
    persistCurrent();
    emitToast(label);
    return { ok: true, url: cleanUrl };
  }

  function removePdfLink(fingerprint: string): boolean {
    if (!fingerprint || !(fingerprint in pdfLinks.value)) return false;
    pushUndo('Removed linked PDF from record');
    const next = { ...pdfLinks.value };
    delete next[fingerprint];
    pdfLinks.value = next;
    lastPdfChangedFingerprints.value = [fingerprint];
    pdfLinksVersion.value += 1;
    mutationVersion.value += 1;
    persistCurrent();
    emitToast('Removed linked PDF from record');
    return true;
  }

  function getEntryTags(fingerprint: string): readonly TagDefinition[] {
    const ids = assignments.value[fingerprint];
    if (!ids || ids.length === 0) return EMPTY_TAG_LIST;
    const map = tagsMap.value;
    const resolved: TagDefinition[] = [];
    for (const id of ids) {
      const def = map[id];
      if (def) resolved.push(def);
    }
    if (resolved.length > 1) {
      resolved.sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }));
    }
    return resolved;
  }

  function getEntryTagNames(fingerprint: string): string[] {
    const ids = assignments.value[fingerprint];
    if (!ids || ids.length === 0) return [];
    return getEntryTags(fingerprint).map((t) => t.name);
  }

  function computeTriState(fingerprints: readonly string[]): Record<string, TagTriStateInfo> {
    const total = fingerprints.length;
    const counts = new Map<string, number>();
    const map = assignments.value;

    for (const fp of fingerprints) {
      const ids = map[fp];
      if (!ids) continue;
      for (const id of ids) {
        counts.set(id, (counts.get(id) ?? 0) + 1);
      }
    }

    const result: Record<string, TagTriStateInfo> = {};
    for (const tag of tagList.value) {
      const count = counts.get(tag.id) ?? 0;
      const state: TriStateStatus =
        total === 0 || count === 0 ? 'none' : count === total ? 'all' : 'some';
      result[tag.id] = { state, count, total };
    }
    return result;
  }

  function matchesFilter(fingerprint: string): boolean {
    const entryTagIds = assignments.value[fingerprint] ?? [];
    if (filterSpecial.value === 'untagged') {
      return entryTagIds.length === 0;
    }
    if (filterSpecial.value === 'tagged') {
      return entryTagIds.length > 0;
    }
    const filterIds = activeFilterTagIds.value;
    if (filterIds.length === 0) return true;

    if (filterMode.value === 'any') {
      return filterIds.some((id) => entryTagIds.includes(id));
    }
    if (filterMode.value === 'all') {
      return filterIds.every((id) => entryTagIds.includes(id));
    }
    // exclude (NOT): hide rows containing any of the chosen tags
    return !filterIds.some((id) => entryTagIds.includes(id));
  }

  function createTag(name: string, color?: TagColorToken): TagDefinition | null {
    const trimmed = name.trim();
    if (!trimmed) return null;
    const existing = findTagByName(trimmed);
    if (existing) return existing;

    const id = generateTagId(trimmed, tagsMap.value);
    const created: TagDefinition = Object.freeze({
      id,
      name: trimmed,
      color: color ?? pickNextColor(),
      createdAt: new Date().toISOString(),
    });
    tagsMap.value = { ...tagsMap.value, [id]: created };
    tagsVersion.value += 1;
    mutationVersion.value += 1;
    persistCurrent();
    return created;
  }

  function renameTag(tagId: string, newName: string): boolean {
    const current = tagsMap.value[tagId];
    const trimmed = newName.trim();
    if (!current || !trimmed) return false;
    const conflict = findTagByName(trimmed);
    if (conflict && conflict.id !== tagId) return false;
    if (current.name === trimmed) return true;

    pushUndo(`Renamed "${current.name}" to "${trimmed}"`);
    tagsMap.value = {
      ...tagsMap.value,
      [tagId]: Object.freeze({ ...current, name: trimmed }),
    };
    tagsVersion.value += 1;
    assignmentsVersion.value += 1;
    mutationVersion.value += 1;
    persistCurrent();
    emitToast(`Renamed tag to "${trimmed}"`);
    return true;
  }

  function recolorTag(tagId: string, color: TagColorToken): void {
    const current = tagsMap.value[tagId];
    if (!current || current.color === color) return;
    tagsMap.value = {
      ...tagsMap.value,
      [tagId]: Object.freeze({ ...current, color }),
    };
    tagsVersion.value += 1;
    mutationVersion.value += 1;
    persistCurrent();
  }

  function deleteTag(tagId: string): void {
    const current = tagsMap.value[tagId];
    if (!current) return;

    pushUndo(`Deleted tag "${current.name}"`);
    const nextTags = { ...tagsMap.value };
    delete nextTags[tagId];

    const nextAssignments: Record<string, readonly string[]> = {};
    for (const [fp, ids] of Object.entries(assignments.value)) {
      const filtered = ids.filter((id) => id !== tagId);
      if (filtered.length > 0) {
        nextAssignments[fp] = Object.freeze(filtered);
      }
    }

    tagsMap.value = nextTags;
    assignments.value = nextAssignments;
    activeFilterTagIds.value = activeFilterTagIds.value.filter((id) => id !== tagId);
    tagsVersion.value += 1;
    assignmentsVersion.value += 1;
    mutationVersion.value += 1;
    persistCurrent();
    emitToast(`Deleted tag "${current.name}"`);
  }

  function applyTriStateChanges(
    fingerprints: readonly string[],
    changes: { add?: readonly string[]; remove?: readonly string[] },
    toastLabel?: string,
  ): number {
    const uniqueFps = Array.from(new Set(fingerprints.filter(Boolean)));
    if (uniqueFps.length === 0) return 0;

    const addIds = (changes.add ?? []).filter((id) => id in tagsMap.value);
    const removeSet = new Set(changes.remove ?? []);
    if (addIds.length === 0 && removeSet.size === 0) return 0;

    const nextAssignments: Record<string, readonly string[]> = { ...assignments.value };
    let changedCount = 0;

    for (const fp of uniqueFps) {
      const prev = nextAssignments[fp] ?? [];
      const set = new Set(prev);
      for (const id of addIds) set.add(id);
      for (const id of removeSet) set.delete(id);

      const nextList = Array.from(set).sort();
      const unchanged =
        nextList.length === prev.length && nextList.every((val, idx) => val === prev[idx]);
      if (!unchanged) {
        changedCount += 1;
        if (nextList.length > 0) {
          nextAssignments[fp] = Object.freeze(nextList);
        } else {
          delete nextAssignments[fp];
        }
      }
    }

    if (changedCount === 0) return 0;

    const label =
      toastLabel ?? `Updated tags on ${changedCount} record${changedCount === 1 ? '' : 's'}`;
    pushUndo(label);
    assignments.value = nextAssignments;
    assignmentsVersion.value += 1;
    mutationVersion.value += 1;
    persistCurrent();
    emitToast(label);
    return changedCount;
  }

  function addTagsToEntries(
    fingerprints: readonly string[],
    tagIds: readonly string[],
    toastLabel?: string,
  ): number {
    const validNames = tagIds
      .map((id) => tagsMap.value[id]?.name)
      .filter((n): n is string => Boolean(n));
    const count = new Set(fingerprints.filter(Boolean)).size;
    const defaultLabel =
      validNames.length === 1
        ? `Added "${validNames[0]}" to ${count} record${count === 1 ? '' : 's'}`
        : `Added ${validNames.length} tags to ${count} record${count === 1 ? '' : 's'}`;
    return applyTriStateChanges(fingerprints, { add: tagIds }, toastLabel ?? defaultLabel);
  }

  function removeTagsFromEntries(
    fingerprints: readonly string[],
    tagIds: readonly string[],
    toastLabel?: string,
  ): number {
    const validNames = tagIds
      .map((id) => tagsMap.value[id]?.name)
      .filter((n): n is string => Boolean(n));
    const count = new Set(fingerprints.filter(Boolean)).size;
    const defaultLabel =
      validNames.length === 1
        ? `Removed "${validNames[0]}" from ${count} record${count === 1 ? '' : 's'}`
        : `Removed ${validNames.length} tags from ${count} record${count === 1 ? '' : 's'}`;
    return applyTriStateChanges(fingerprints, { remove: tagIds }, toastLabel ?? defaultLabel);
  }

  function toggleTagOnEntry(fingerprint: string, tagId: string): void {
    const current = assignments.value[fingerprint] ?? [];
    if (current.includes(tagId)) {
      removeTagsFromEntries([fingerprint], [tagId]);
    } else {
      addTagsToEntries([fingerprint], [tagId]);
    }
  }

  function importEmbeddedTags(doc: CamtDocument): {
    tagsCreated: number;
    recordsUpdated: number;
    pdfLinksImported: number;
  } {
    const bundle = doc.embeddedTags;
    if (!bundle) return { tagsCreated: 0, recordsUpdated: 0, pdfLinksImported: 0 };

    const nextTags: Record<string, TagDefinition> = { ...tagsMap.value };
    const nextAssignments: Record<string, readonly string[]> = { ...assignments.value };
    const nextPdfLinks: Record<string, string> = { ...pdfLinks.value };
    const idMap = new Map<string, string>();

    // Index existing tags by lower-cased name for case-insensitive deduplication
    const existingByName = new Map<string, TagDefinition>();
    for (const t of Object.values(nextTags)) {
      existingByName.set(t.name.toLowerCase(), t);
    }

    const colorCounts = new Map<TagColorToken, number>();
    for (const c of TAG_COLORS) colorCounts.set(c, 0);
    for (const t of Object.values(nextTags)) {
      colorCounts.set(t.color, (colorCounts.get(t.color) ?? 0) + 1);
    }
    const pickBalancedColor = (): TagColorToken => {
      let best: TagColorToken = TAG_COLORS[0];
      let min = Number.POSITIVE_INFINITY;
      for (const c of TAG_COLORS) {
        const count = colorCounts.get(c) ?? 0;
        if (count < min) {
          min = count;
          best = c;
        }
      }
      colorCounts.set(best, (colorCounts.get(best) ?? 0) + 1);
      return best;
    };

    let tagsCreated = 0;
    for (const def of bundle.tags) {
      const trimmed = def.name.trim();
      if (!trimmed) continue;
      const existing = existingByName.get(trimmed.toLowerCase());
      if (existing) {
        idMap.set(def.id, existing.id);
        continue;
      }
      const color: TagColorToken =
        def.color && (TAG_COLORS as readonly string[]).includes(def.color)
          ? (def.color as TagColorToken)
          : pickBalancedColor();
      const newId = generateTagId(trimmed, nextTags);
      const created: TagDefinition = Object.freeze({
        id: newId,
        name: trimmed,
        color,
        createdAt: new Date().toISOString(),
      });
      nextTags[newId] = created;
      existingByName.set(trimmed.toLowerCase(), created);
      colorCounts.set(color, (colorCounts.get(color) ?? 0) + 1);
      idMap.set(def.id, newId);
      tagsCreated += 1;
    }

    // Collect valid fingerprints from the loaded document for primary + index fallback resolution
    const docFingerprints = new Set<string>();
    for (const stmt of doc.statements) {
      for (const entry of stmt.entries) {
        docFingerprints.add(entry.fingerprint);
      }
    }

    let recordsUpdated = 0;
    let pdfLinksImported = 0;
    const changedPdfFps: string[] = [];
    for (const item of bundle.assignments) {
      let targetFp = item.fingerprint;
      if (!targetFp || !docFingerprints.has(targetFp)) {
        if (item.stmtIndex !== undefined && item.ntryIndex !== undefined) {
          const fallbackEntry = doc.statements[item.stmtIndex]?.entries[item.ntryIndex];
          if (fallbackEntry) {
            targetFp = fallbackEntry.fingerprint;
          }
        }
      }
      if (!targetFp) continue;

      const mappedIds = item.tagIds
        .map((id) => idMap.get(id))
        .filter((id): id is string => Boolean(id));
      if (mappedIds.length > 0) {
        const prev = nextAssignments[targetFp] ?? [];
        const merged = Array.from(new Set([...prev, ...mappedIds])).sort();
        const unchanged =
          merged.length === prev.length && merged.every((val, idx) => val === prev[idx]);
        if (!unchanged) {
          nextAssignments[targetFp] = Object.freeze(merged);
          recordsUpdated += 1;
        }
      }

      const cleanPdfUrl = sanitizeExternalPdfUrl(item.pdfUrl);
      if (cleanPdfUrl && nextPdfLinks[targetFp] !== cleanPdfUrl) {
        nextPdfLinks[targetFp] = cleanPdfUrl;
        pdfLinksImported += 1;
        changedPdfFps.push(targetFp);
      }
    }

    if (tagsCreated === 0 && recordsUpdated === 0 && pdfLinksImported === 0) {
      return { tagsCreated: 0, recordsUpdated: 0, pdfLinksImported: 0 };
    }

    const summaryParts: string[] = [];
    if (tagsCreated > 0) {
      summaryParts.push(`${tagsCreated} tag${tagsCreated === 1 ? '' : 's'}`);
    }
    if (recordsUpdated > 0) {
      summaryParts.push(`${recordsUpdated} tagged record${recordsUpdated === 1 ? '' : 's'}`);
    }
    if (pdfLinksImported > 0) {
      summaryParts.push(`${pdfLinksImported} PDF link${pdfLinksImported === 1 ? '' : 's'}`);
    }
    const toastMessage = `Imported ${summaryParts.join(', ')} from ${doc.fileName}`;

    pushUndo(toastMessage);
    tagsMap.value = nextTags;
    assignments.value = nextAssignments;
    pdfLinks.value = nextPdfLinks;
    if (tagsCreated > 0) tagsVersion.value += 1;
    if (recordsUpdated > 0) assignmentsVersion.value += 1;
    if (pdfLinksImported > 0) {
      lastPdfChangedFingerprints.value = changedPdfFps;
      pdfLinksVersion.value += 1;
    }
    mutationVersion.value += 1;
    persistCurrent();
    emitToast(toastMessage);

    return { tagsCreated, recordsUpdated, pdfLinksImported };
  }

  function clearAllTags(): void {
    if (Object.keys(tagsMap.value).length === 0 && Object.keys(assignments.value).length === 0) {
      return;
    }
    pushUndo('Cleared all tags');
    tagsMap.value = {};
    assignments.value = {};
    activeFilterTagIds.value = [];
    filterSpecial.value = 'none';
    tagsVersion.value += 1;
    assignmentsVersion.value += 1;
    mutationVersion.value += 1;
    persistCurrent();
    emitToast('Cleared all saved tags');
  }

  function undo(): boolean {
    const stack = undoStack.value;
    if (stack.length === 0) return false;
    const last = stack[stack.length - 1]!;
    undoStack.value = stack.slice(0, -1);
    tagsMap.value = last.prevTags;
    assignments.value = last.prevAssignments;
    pdfLinks.value = last.prevPdfLinks;
    activeFilterTagIds.value = activeFilterTagIds.value.filter((id) => id in last.prevTags);
    tagsVersion.value += 1;
    assignmentsVersion.value += 1;
    lastPdfChangedFingerprints.value = null;
    pdfLinksVersion.value += 1;
    mutationVersion.value += 1;
    persistCurrent();
    lastToast.value = null;
    return true;
  }

  function setFilterSpecial(special: TagFilterSpecial): void {
    filterSpecial.value = special;
    if (special !== 'none') {
      activeFilterTagIds.value = [];
    }
  }

  function toggleFilterTag(tagId: string): void {
    if (!(tagId in tagsMap.value)) return;
    filterSpecial.value = 'none';
    if (activeFilterTagIds.value.includes(tagId)) {
      activeFilterTagIds.value = activeFilterTagIds.value.filter((id) => id !== tagId);
    } else {
      activeFilterTagIds.value = [...activeFilterTagIds.value, tagId];
    }
  }

  function setFilterMode(mode: TagFilterMode): void {
    filterMode.value = mode;
  }

  function clearTagFilter(): void {
    filterSpecial.value = 'none';
    activeFilterTagIds.value = [];
  }

  return {
    tagsMap,
    assignments,
    pdfLinks,
    tagsVersion,
    assignmentsVersion,
    pdfLinksVersion,
    lastPdfChangedFingerprints,
    mutationVersion,
    storageWarning,
    lastToast,
    canUndo,
    filterMode,
    filterSpecial,
    activeFilterTagIds,
    tagList,
    hasTagFilter,
    getTag,
    findTagByName,
    getEntryTagIds,
    getEntryTags,
    getEntryTagNames,
    getPdfLink,
    hasPdfLink,
    setPdfLink,
    removePdfLink,
    computeTriState,
    matchesFilter,
    createTag,
    renameTag,
    recolorTag,
    deleteTag,
    applyTriStateChanges,
    addTagsToEntries,
    removeTagsFromEntries,
    toggleTagOnEntry,
    importEmbeddedTags,
    clearAllTags,
    undo,
    dismissToast,
    setFilterSpecial,
    toggleFilterTag,
    setFilterMode,
    clearTagFilter,
  };
});
