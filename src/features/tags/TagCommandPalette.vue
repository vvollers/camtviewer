<script setup lang="ts">
import { Check, Minus, Plus, Search, Tag, X } from '@lucide/vue';
import { computed, nextTick, ref, watch } from 'vue';
import { useTagsStore, type TriStateStatus } from '@/stores/tags';
import type { TagDefinition } from '@/utils/tagStorage';
import { TAG_COLOR_STYLES } from './tagColors';

export type TagPaletteScope = 'focused' | 'selected' | 'filtered';

const props = defineProps<{
  open: boolean;
  initialScope: TagPaletteScope;
  focusedFingerprint: string | null;
  focusedLabel: string;
  selectedFingerprints: readonly string[];
  filteredFingerprints: readonly string[];
}>();

const emit = defineEmits<{
  close: [];
}>();

const tagsStore = useTagsStore();

const searchInputRef = ref<HTMLInputElement | null>(null);
const scope = ref<TagPaletteScope>('focused');
const query = ref('');
const highlightedIndex = ref(0);
/** Draft per-tag tri-state override before clicking Apply / pressing Enter. */
const overrides = ref<Record<string, 'add' | 'remove'>>({});

const scopeOptions = computed<
  ReadonlyArray<{
    id: TagPaletteScope;
    label: string;
    count: number;
    disabled: boolean;
  }>
>(() => [
  {
    id: 'focused',
    label: 'Focused',
    count: props.focusedFingerprint ? 1 : 0,
    disabled: !props.focusedFingerprint,
  },
  {
    id: 'selected',
    label: 'Selected',
    count: props.selectedFingerprints.length,
    disabled: props.selectedFingerprints.length === 0,
  },
  {
    id: 'filtered',
    label: 'Filtered',
    count: props.filteredFingerprints.length,
    disabled: props.filteredFingerprints.length === 0,
  },
]);

const targetFingerprints = computed<readonly string[]>(() => {
  if (scope.value === 'focused') {
    return props.focusedFingerprint ? [props.focusedFingerprint] : [];
  }
  if (scope.value === 'selected') {
    return props.selectedFingerprints;
  }
  return props.filteredFingerprints;
});

const baseTriState = computed(() => {
  if (!props.open) return {};
  void tagsStore.assignmentsVersion;
  return tagsStore.computeTriState(targetFingerprints.value);
});

const matchingTags = computed<readonly TagDefinition[]>(() => {
  const q = query.value.trim().toLowerCase();
  if (!q) return tagsStore.tagList;
  return tagsStore.tagList.filter((t) => t.name.toLowerCase().includes(q));
});

const canCreateNew = computed(() => {
  const trimmed = query.value.trim();
  if (!trimmed) return false;
  return !tagsStore.findTagByName(trimmed);
});

const pendingDiff = computed(() => {
  const add: string[] = [];
  const remove: string[] = [];
  for (const [tagId, action] of Object.entries(overrides.value)) {
    if (action === 'add') add.push(tagId);
    else remove.push(tagId);
  }
  return { add, remove, hasChanges: add.length > 0 || remove.length > 0 };
});

function resolveInitialScope(): TagPaletteScope {
  const enabled = scopeOptions.value.filter((s) => !s.disabled);
  if (enabled.some((s) => s.id === props.initialScope)) {
    return props.initialScope;
  }
  if (props.selectedFingerprints.length > 0) return 'selected';
  if (props.focusedFingerprint) return 'focused';
  return 'filtered';
}

watch(
  () => props.open,
  (isOpen) => {
    if (isOpen) {
      scope.value = resolveInitialScope();
      query.value = '';
      overrides.value = {};
      highlightedIndex.value = 0;
      nextTick(() => searchInputRef.value?.focus());
    }
  },
);

watch(scope, () => {
  overrides.value = {};
});

watch(matchingTags, (list) => {
  if (highlightedIndex.value >= list.length) {
    highlightedIndex.value = Math.max(0, list.length - 1);
  }
});

function effectiveState(tagId: string): TriStateStatus {
  const override = overrides.value[tagId];
  if (override === 'add') return 'all';
  if (override === 'remove') return 'none';
  return baseTriState.value[tagId]?.state ?? 'none';
}

function toggleTag(tagId: string): void {
  const base = baseTriState.value[tagId]?.state ?? 'none';
  const current = effectiveState(tagId);
  const nextOverrides = { ...overrides.value };

  if (current === 'all') {
    // Switching to unchecked -> remove from all targets
    if (base === 'none') {
      delete nextOverrides[tagId];
    } else {
      nextOverrides[tagId] = 'remove';
    }
  } else {
    // Switching from 'none' or 'some' -> add to all targets
    if (base === 'all') {
      delete nextOverrides[tagId];
    } else {
      nextOverrides[tagId] = 'add';
    }
  }
  overrides.value = nextOverrides;
}

function createAndSelect(): void {
  const name = query.value.trim();
  if (!name) return;
  const created = tagsStore.createTag(name);
  if (!created) return;
  overrides.value = { ...overrides.value, [created.id]: 'add' };
  query.value = '';
  highlightedIndex.value = 0;
  nextTick(() => searchInputRef.value?.focus());
}

function cycleScope(): void {
  const enabled = scopeOptions.value.filter((s) => !s.disabled);
  if (enabled.length <= 1) return;
  const idx = enabled.findIndex((s) => s.id === scope.value);
  const next = enabled[(idx + 1) % enabled.length];
  if (next) scope.value = next.id;
}

function commitChanges(): void {
  if (canCreateNew.value && !pendingDiff.value.hasChanges) {
    createAndSelect();
    return;
  }
  const targets = targetFingerprints.value;
  if (targets.length > 0 && pendingDiff.value.hasChanges) {
    const scopeText =
      scope.value === 'focused'
        ? '1 record'
        : `${targets.length} ${scope.value} record${targets.length === 1 ? '' : 's'}`;
    tagsStore.applyTriStateChanges(
      targets,
      { add: pendingDiff.value.add, remove: pendingDiff.value.remove },
      `Updated tags on ${scopeText}`,
    );
  }
  emit('close');
}

function handlePaletteKeyDown(event: KeyboardEvent): void {
  if (event.key === 'Escape') {
    event.preventDefault();
    event.stopPropagation();
    emit('close');
    return;
  }

  if (event.key === 'Tab') {
    event.preventDefault();
    cycleScope();
    return;
  }

  if (event.key === 'ArrowDown') {
    event.preventDefault();
    if (matchingTags.value.length > 0) {
      highlightedIndex.value = (highlightedIndex.value + 1) % matchingTags.value.length;
    }
    return;
  }

  if (event.key === 'ArrowUp') {
    event.preventDefault();
    if (matchingTags.value.length > 0) {
      highlightedIndex.value =
        (highlightedIndex.value - 1 + matchingTags.value.length) % matchingTags.value.length;
    }
    return;
  }

  // Space toggles highlighted tag when input is empty (or Ctrl/Meta+Space anytime)
  if (event.key === ' ' && (query.value === '' || event.ctrlKey || event.metaKey)) {
    const tag = matchingTags.value[highlightedIndex.value];
    if (tag) {
      event.preventDefault();
      toggleTag(tag.id);
    }
    return;
  }

  // Number keys 1-9 toggle top visible tags directly when search input is empty
  if (
    query.value === '' &&
    !event.ctrlKey &&
    !event.metaKey &&
    !event.altKey &&
    /^[1-9]$/.test(event.key)
  ) {
    const idx = Number.parseInt(event.key, 10) - 1;
    const tag = matchingTags.value[idx];
    if (tag) {
      event.preventDefault();
      highlightedIndex.value = idx;
      toggleTag(tag.id);
    }
    return;
  }

  if (event.key === 'Enter') {
    event.preventDefault();
    if (canCreateNew.value && query.value.trim().length > 0) {
      createAndSelect();
      return;
    }
    commitChanges();
  }
}
</script>

<template>
  <Teleport to="body">
    <div
      v-if="open"
      class="fixed inset-0 z-50 flex items-start justify-center bg-slate-950/35 px-4 pt-[12vh] backdrop-blur-[1px]"
      @click.self="emit('close')"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="tag-palette-title"
        class="flex w-full max-w-[480px] flex-col overflow-hidden rounded-xl border border-border-strong bg-surface shadow-2xl"
        @keydown="handlePaletteKeyDown"
      >
        <!-- Header & Scope Switcher -->
        <div class="border-b border-border px-4 pt-3.5 pb-3">
          <div class="flex items-center justify-between gap-2">
            <div class="flex items-center gap-2">
              <Tag class="size-4 text-accent" :stroke-width="1.75" aria-hidden="true" />
              <h2 id="tag-palette-title" class="text-sm font-semibold text-ink">Tag Records</h2>
            </div>
            <button
              type="button"
              aria-label="Close tag palette"
              class="inline-flex size-6 items-center justify-center rounded text-ink-muted hover:bg-surface-subtle hover:text-ink cursor-pointer"
              @click="emit('close')"
            >
              <X class="size-4" :stroke-width="1.75" aria-hidden="true" />
            </button>
          </div>

          <div
            role="tablist"
            aria-label="Tagging target scope"
            class="mt-2.5 flex items-center gap-1.5"
          >
            <button
              v-for="opt in scopeOptions"
              :key="opt.id"
              type="button"
              role="tab"
              :aria-selected="scope === opt.id"
              :disabled="opt.disabled"
              :class="[
                'inline-flex h-7 items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium tabular-nums cursor-pointer disabled:cursor-not-allowed disabled:opacity-40',
                scope === opt.id
                  ? 'border-accent bg-accent text-white dark:text-slate-950'
                  : 'border-border-strong bg-surface-subtle text-ink-secondary hover:text-ink',
              ]"
              @click="scope = opt.id"
            >
              <span>{{ opt.label }}</span>
              <span class="font-mono text-[11px]">({{ opt.count }})</span>
            </button>
            <kbd
              class="ml-auto hidden rounded border border-border bg-surface-subtle px-1.5 py-0.5 font-mono text-[10px] text-ink-muted sm:inline"
            >
              Tab
            </kbd>
          </div>

          <p
            v-if="scope === 'focused' && focusedLabel"
            class="mt-1.5 truncate text-[11px] text-ink-muted"
          >
            Target: <span class="font-medium text-ink-secondary">{{ focusedLabel }}</span>
          </p>
        </div>

        <!-- Search / Create Input -->
        <div class="border-b border-border px-4 py-2.5">
          <div class="relative flex items-center">
            <Search
              class="pointer-events-none absolute left-2.5 size-3.5 text-ink-muted"
              :stroke-width="1.75"
              aria-hidden="true"
            />
            <input
              ref="searchInputRef"
              v-model="query"
              type="text"
              maxlength="40"
              aria-label="Search existing tags or type a new tag name"
              placeholder="Search tags or type to create new…"
              class="h-8 w-full rounded-md border border-border-strong bg-surface pr-3 pl-8 text-xs text-ink placeholder:text-ink-muted focus:border-accent focus:outline-none"
            />
          </div>
        </div>

        <!-- Tri-State Tag List -->
        <div class="max-h-[290px] overflow-y-auto px-2 py-2">
          <!-- Create new tag row -->
          <button
            v-if="canCreateNew"
            type="button"
            class="mb-1 flex w-full items-center justify-between gap-2 rounded-md border border-dashed border-accent/60 bg-accent-soft/60 px-3 py-2 text-left text-xs font-medium text-accent hover:bg-accent-soft cursor-pointer"
            @click="createAndSelect"
          >
            <span class="flex items-center gap-2 truncate">
              <Plus class="size-3.5 shrink-0" :stroke-width="2" aria-hidden="true" />
              <span class="truncate">Create &ldquo;{{ query.trim() }}&rdquo; and select</span>
            </span>
            <kbd class="shrink-0 rounded border border-accent/40 px-1 font-mono text-[10px]">
              Enter
            </kbd>
          </button>

          <p
            v-if="matchingTags.length === 0 && !canCreateNew"
            class="px-3 py-6 text-center text-xs text-ink-muted"
          >
            Type a tag name above and press Enter to create your first tag.
          </p>

          <div v-else class="space-y-0.5" role="listbox" aria-label="Available tags">
            <button
              v-for="(tag, idx) in matchingTags"
              :key="tag.id"
              type="button"
              role="option"
              :aria-selected="effectiveState(tag.id) === 'all'"
              :class="[
                'flex w-full items-center justify-between gap-2 rounded-md px-2.5 py-2 text-left text-xs cursor-pointer',
                highlightedIndex === idx
                  ? 'bg-surface-hover text-ink'
                  : 'text-ink-secondary hover:bg-surface-subtle hover:text-ink',
              ]"
              @mouseenter="highlightedIndex = idx"
              @click="toggleTag(tag.id)"
            >
              <span class="flex min-w-0 items-center gap-2.5">
                <!-- Tri-state checkbox indicator -->
                <span
                  :class="[
                    'flex size-4 shrink-0 items-center justify-center rounded border',
                    effectiveState(tag.id) === 'all'
                      ? 'border-accent bg-accent text-white dark:text-slate-950'
                      : effectiveState(tag.id) === 'some'
                        ? 'border-accent bg-accent-soft text-accent'
                        : 'border-border-strong bg-surface',
                  ]"
                  aria-hidden="true"
                >
                  <Check
                    v-if="effectiveState(tag.id) === 'all'"
                    class="size-3"
                    :stroke-width="2.75"
                  />
                  <Minus
                    v-else-if="effectiveState(tag.id) === 'some'"
                    class="size-3"
                    :stroke-width="2.75"
                  />
                </span>

                <span
                  :class="['size-2 shrink-0 rounded-full', TAG_COLOR_STYLES[tag.color].dot]"
                  aria-hidden="true"
                />

                <span class="truncate font-medium text-ink">{{ tag.name }}</span>

                <span
                  v-if="overrides[tag.id] === 'add'"
                  class="rounded bg-credit-soft px-1.5 py-0.5 text-[10px] font-semibold text-credit"
                >
                  + add
                </span>
                <span
                  v-else-if="overrides[tag.id] === 'remove'"
                  class="rounded bg-danger-soft px-1.5 py-0.5 text-[10px] font-semibold text-danger"
                >
                  − remove
                </span>
              </span>

              <span class="flex shrink-0 items-center gap-2">
                <span class="font-mono text-[11px] text-ink-muted tabular-nums">
                  {{ baseTriState[tag.id]?.count ?? 0 }}/{{ targetFingerprints.length }}
                </span>
                <kbd
                  v-if="idx < 9 && query === ''"
                  class="rounded border border-border bg-surface-subtle px-1 font-mono text-[10px] text-ink-muted"
                >
                  {{ idx + 1 }}
                </kbd>
              </span>
            </button>
          </div>
        </div>

        <!-- Footer -->
        <div
          class="flex flex-wrap items-center justify-between gap-2 border-t border-border bg-surface-subtle/40 px-4 py-2.5 text-[11px]"
        >
          <div class="text-ink-muted">
            <template v-if="pendingDiff.hasChanges">
              <span v-if="pendingDiff.add.length > 0" class="font-semibold text-credit">
                +{{ pendingDiff.add.length }} add
              </span>
              <span v-if="pendingDiff.add.length > 0 && pendingDiff.remove.length > 0"> · </span>
              <span v-if="pendingDiff.remove.length > 0" class="font-semibold text-danger">
                −{{ pendingDiff.remove.length }} remove
              </span>
            </template>
            <template v-else>
              <span>1–9 or Space toggle · Enter apply · Esc close</span>
            </template>
          </div>

          <div class="flex items-center gap-1.5">
            <button
              type="button"
              class="h-7 rounded-md border border-border-strong bg-surface px-2.5 text-xs font-medium text-ink-secondary hover:bg-surface-subtle hover:text-ink cursor-pointer"
              @click="emit('close')"
            >
              Cancel
            </button>
            <button
              type="button"
              :disabled="!pendingDiff.hasChanges || targetFingerprints.length === 0"
              class="h-7 rounded-md bg-accent px-3 text-xs font-semibold text-white transition-colors hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-45 dark:text-slate-950 cursor-pointer"
              @click="commitChanges"
            >
              Apply ({{ targetFingerprints.length }})
            </button>
          </div>
        </div>
      </div>
    </div>
  </Teleport>
</template>
