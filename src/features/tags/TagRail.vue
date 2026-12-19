<script setup lang="ts">
import {
  Check,
  Download,
  Minus,
  PanelLeftClose,
  Pencil,
  Plus,
  Search,
  Tag,
  Trash2,
  X,
} from '@lucide/vue';
import { computed, nextTick, ref } from 'vue';
import { useTagsStore, type TagFilterMode } from '@/stores/tags';
import { TAG_COLORS, type TagColorToken, type TagDefinition } from '@/utils/tagStorage';
import { TAG_COLOR_STYLES } from './tagColors';

const props = defineProps<{
  statementFingerprints: readonly string[];
  selectedFingerprints: readonly string[];
}>();

const emit = defineEmits<{
  collapse: [];
  exportXml: [];
}>();

const tagsStore = useTagsStore();

const searchInputRef = ref<HTMLInputElement | null>(null);
const newTagInputRef = ref<HTMLInputElement | null>(null);

const filterQuery = ref('');
const creating = ref(false);
const newTagName = ref('');
const newTagColor = ref<TagColorToken>('blue');

const editingTagId = ref<string | null>(null);
const editName = ref('');
const editColor = ref<TagColorToken>('blue');
const confirmClearAll = ref(false);

const statementStats = computed(() => {
  // Recompute only when assignments change (not when merely creating/recoloring a tag)
  void tagsStore.assignmentsVersion;
  const total = props.statementFingerprints.length;
  let tagged = 0;
  const perTag = new Map<string, number>();

  for (const fp of props.statementFingerprints) {
    const ids = tagsStore.getEntryTagIds(fp);
    if (ids.length > 0) {
      tagged += 1;
      for (const id of ids) {
        perTag.set(id, (perTag.get(id) ?? 0) + 1);
      }
    }
  }

  return {
    total,
    tagged,
    untagged: total - tagged,
    perTag,
  };
});

const visibleTags = computed<readonly TagDefinition[]>(() => {
  const q = filterQuery.value.trim().toLowerCase();
  if (!q) return tagsStore.tagList;
  return tagsStore.tagList.filter((t) => t.name.toLowerCase().includes(q));
});

const filterModes: ReadonlyArray<{ id: TagFilterMode; label: string; title: string }> = [
  { id: 'any', label: 'Any', title: 'Match records with any selected tag (OR)' },
  { id: 'all', label: 'All', title: 'Match records with all selected tags (AND)' },
  { id: 'exclude', label: 'Not', title: 'Exclude records with any selected tag (NOT)' },
];

function openCreator(): void {
  creating.value = true;
  newTagName.value = '';
  // Pick a balanced default color
  const usedCounts = new Map<TagColorToken, number>();
  for (const c of TAG_COLORS) usedCounts.set(c, 0);
  for (const t of tagsStore.tagList) {
    usedCounts.set(t.color, (usedCounts.get(t.color) ?? 0) + 1);
  }
  let best: TagColorToken = 'blue';
  let min = Number.POSITIVE_INFINITY;
  for (const c of TAG_COLORS) {
    const count = usedCounts.get(c) ?? 0;
    if (count < min) {
      min = count;
      best = c;
    }
  }
  newTagColor.value = best;
  nextTick(() => newTagInputRef.value?.focus());
}

function submitNewTag(): void {
  const created = tagsStore.createTag(newTagName.value, newTagColor.value);
  if (!created) return;
  newTagName.value = '';
  creating.value = false;
}

function startEdit(tag: TagDefinition): void {
  editingTagId.value = tag.id;
  editName.value = tag.name;
  editColor.value = tag.color;
}

function saveEdit(tagId: string): void {
  tagsStore.recolorTag(tagId, editColor.value);
  const ok = tagsStore.renameTag(tagId, editName.value);
  if (ok) {
    editingTagId.value = null;
  }
}

function cancelEdit(): void {
  editingTagId.value = null;
}

const selectedTriState = computed(() => {
  void tagsStore.assignmentsVersion;
  if (props.selectedFingerprints.length === 0) return null;
  return tagsStore.computeTriState(props.selectedFingerprints);
});

function toggleTagOnSelected(tag: TagDefinition): void {
  if (props.selectedFingerprints.length === 0) return;
  const isAllApplied = selectedTriState.value?.[tag.id]?.state === 'all';
  if (isAllApplied) {
    tagsStore.removeTagsFromEntries(props.selectedFingerprints, [tag.id]);
  } else {
    tagsStore.addTagsToEntries(props.selectedFingerprints, [tag.id]);
  }
}

function handleClearAllClick(): void {
  if (!confirmClearAll.value) {
    confirmClearAll.value = true;
    return;
  }
  confirmClearAll.value = false;
  tagsStore.clearAllTags();
}

function focusFilter(): void {
  nextTick(() => {
    searchInputRef.value?.focus();
    searchInputRef.value?.select();
  });
}

defineExpose({ focusFilter });
</script>

<template>
  <aside
    aria-label="Tags filter and management"
    class="flex h-full w-[200px] shrink-0 flex-col border-r border-border bg-surface text-xs"
  >
    <!-- Header -->
    <div class="flex items-center justify-between gap-1.5 border-b border-border px-3 py-2.5">
      <div class="flex items-center gap-1.5">
        <Tag class="size-3.5 text-accent" :stroke-width="1.75" aria-hidden="true" />
        <h2 class="text-[11px] font-semibold tracking-wider text-ink-muted uppercase">Tags</h2>
        <span
          v-if="tagsStore.tagList.length > 0"
          class="font-mono text-[10px] text-ink-muted tabular-nums"
        >
          ({{ tagsStore.tagList.length }})
        </span>
      </div>

      <div class="flex items-center gap-0.5">
        <button
          type="button"
          class="inline-flex h-6 items-center gap-1 rounded px-1.5 text-[11px] font-medium text-accent transition-colors hover:bg-accent-soft cursor-pointer"
          @click="openCreator"
        >
          <Plus class="size-3" :stroke-width="2" aria-hidden="true" />
          New
        </button>
        <button
          type="button"
          aria-label="Collapse tags sidebar"
          title="Collapse tags sidebar (Shift+T)"
          class="inline-flex size-6 items-center justify-center rounded text-ink-muted hover:bg-surface-subtle hover:text-ink cursor-pointer"
          @click="emit('collapse')"
        >
          <PanelLeftClose class="size-3.5" :stroke-width="1.75" aria-hidden="true" />
        </button>
      </div>
    </div>

    <!-- Inline New Tag Creator -->
    <form
      v-if="creating"
      class="border-b border-border bg-surface-subtle/50 px-3 py-2.5"
      @submit.prevent="submitNewTag"
    >
      <label class="sr-only" for="new-tag-rail-input">New tag name</label>
      <input
        id="new-tag-rail-input"
        ref="newTagInputRef"
        v-model="newTagName"
        type="text"
        maxlength="40"
        placeholder="Tag name (e.g. VAT, Hosting)"
        class="h-7 w-full rounded border border-border-strong bg-surface px-2 text-xs text-ink placeholder:text-ink-muted focus:border-accent focus:outline-none"
        @keydown.escape.prevent="creating = false"
      />
      <div class="mt-2 flex items-center justify-between gap-1">
        <div role="radiogroup" aria-label="Tag color" class="flex items-center gap-1">
          <button
            v-for="color in TAG_COLORS"
            :key="color"
            type="button"
            role="radio"
            :aria-checked="newTagColor === color"
            :aria-label="TAG_COLOR_STYLES[color].label"
            :class="[
              'size-4 rounded-full transition-transform cursor-pointer',
              TAG_COLOR_STYLES[color].dot,
              newTagColor === color
                ? 'scale-110 ring-2 ring-offset-1 ring-offset-surface ' +
                  TAG_COLOR_STYLES[color].activeRing
                : 'opacity-70 hover:opacity-100',
            ]"
            @click="newTagColor = color"
          />
        </div>
      </div>
      <div class="mt-2 flex items-center justify-end gap-1">
        <button
          type="button"
          class="rounded px-2 py-1 text-[11px] font-medium text-ink-muted hover:bg-surface-subtle hover:text-ink cursor-pointer"
          @click="creating = false"
        >
          Cancel
        </button>
        <button
          type="submit"
          :disabled="!newTagName.trim()"
          class="rounded bg-accent px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-accent-hover disabled:opacity-40 dark:text-slate-950 cursor-pointer"
        >
          Create
        </button>
      </div>
    </form>

    <!-- System Views (All / Untagged / Tagged) -->
    <div class="border-b border-border px-2 py-2 space-y-0.5">
      <button
        type="button"
        :aria-pressed="!tagsStore.hasTagFilter"
        :class="[
          'flex w-full items-center justify-between rounded-md px-2 py-1.5 text-left transition-colors cursor-pointer',
          !tagsStore.hasTagFilter
            ? 'bg-accent-soft font-semibold text-accent'
            : 'text-ink-secondary hover:bg-surface-subtle hover:text-ink',
        ]"
        @click="tagsStore.clearTagFilter()"
      >
        <span>All transactions</span>
        <span class="font-mono text-[11px] tabular-nums opacity-80">
          {{ statementStats.total }}
        </span>
      </button>

      <button
        type="button"
        :aria-pressed="tagsStore.filterSpecial === 'untagged'"
        :class="[
          'flex w-full items-center justify-between rounded-md px-2 py-1.5 text-left transition-colors cursor-pointer',
          tagsStore.filterSpecial === 'untagged'
            ? 'bg-warning-soft font-semibold text-warning'
            : 'text-ink-secondary hover:bg-surface-subtle hover:text-ink',
        ]"
        @click="
          tagsStore.setFilterSpecial(tagsStore.filterSpecial === 'untagged' ? 'none' : 'untagged')
        "
      >
        <span>Untagged</span>
        <span class="font-mono text-[11px] tabular-nums opacity-85">
          {{ statementStats.untagged }}
        </span>
      </button>

      <button
        type="button"
        :aria-pressed="tagsStore.filterSpecial === 'tagged'"
        :class="[
          'flex w-full items-center justify-between rounded-md px-2 py-1.5 text-left transition-colors cursor-pointer',
          tagsStore.filterSpecial === 'tagged'
            ? 'bg-accent-soft font-semibold text-accent'
            : 'text-ink-secondary hover:bg-surface-subtle hover:text-ink',
        ]"
        @click="
          tagsStore.setFilterSpecial(tagsStore.filterSpecial === 'tagged' ? 'none' : 'tagged')
        "
      >
        <span>Tagged</span>
        <span class="font-mono text-[11px] tabular-nums opacity-80">
          {{ statementStats.tagged }}
        </span>
      </button>
    </div>

    <!-- Filter Search + Match Mode -->
    <div class="border-b border-border px-2.5 py-2 space-y-2">
      <div class="relative flex items-center">
        <Search
          class="pointer-events-none absolute left-2 size-3 text-ink-muted"
          :stroke-width="1.75"
          aria-hidden="true"
        />
        <input
          ref="searchInputRef"
          v-model="filterQuery"
          type="search"
          aria-label="Filter tag list"
          placeholder="Filter tags…"
          class="h-7 w-full rounded border border-border-strong bg-surface pr-6 pl-6.5 text-[11px] text-ink placeholder:text-ink-muted focus:border-accent focus:outline-none"
        />
        <button
          v-if="filterQuery"
          type="button"
          aria-label="Clear tag search"
          class="absolute right-1 inline-flex size-4 items-center justify-center rounded text-ink-muted hover:text-ink cursor-pointer"
          @click="filterQuery = ''"
        >
          <X class="size-3" :stroke-width="1.75" aria-hidden="true" />
        </button>
      </div>

      <div class="flex items-center justify-between gap-1">
        <span class="text-[10px] font-semibold tracking-wide text-ink-muted uppercase">Match</span>
        <div
          role="group"
          aria-label="Tag filter match mode"
          class="inline-flex rounded-md border border-border bg-surface-subtle p-0.5"
        >
          <button
            v-for="mode in filterModes"
            :key="mode.id"
            type="button"
            :title="mode.title"
            :aria-pressed="tagsStore.filterMode === mode.id"
            :class="[
              'rounded px-2 py-0.5 text-[10px] font-semibold transition-colors cursor-pointer',
              tagsStore.filterMode === mode.id
                ? 'bg-surface text-accent shadow-xs'
                : 'text-ink-muted hover:text-ink',
            ]"
            @click="tagsStore.setFilterMode(mode.id)"
          >
            {{ mode.label }}
          </button>
        </div>
      </div>
    </div>

    <!-- User Tags List -->
    <div class="min-h-0 flex-1 overflow-y-auto px-2 py-2">
      <div
        v-if="tagsStore.tagList.length === 0"
        class="rounded-md border border-dashed border-border px-3 py-4 text-center text-[11px] text-ink-muted"
      >
        <p class="font-medium text-ink-secondary">No tags yet</p>
        <p class="mt-1 leading-4">
          Click <strong class="text-ink">+ New</strong> or press
          <kbd class="rounded border border-border bg-surface-subtle px-1 font-mono text-[10px]"
            >T</kbd
          >
          to tag records.
        </p>
      </div>

      <p
        v-else-if="visibleTags.length === 0"
        class="px-2 py-3 text-center text-[11px] text-ink-muted"
      >
        No matching tags.
      </p>

      <ul v-else class="space-y-0.5" aria-label="User tags">
        <li v-for="tag in visibleTags" :key="tag.id">
          <!-- Inline Edit Row -->
          <form
            v-if="editingTagId === tag.id"
            class="rounded-md border border-accent/50 bg-surface-subtle/60 p-2"
            @submit.prevent="saveEdit(tag.id)"
          >
            <input
              v-model="editName"
              type="text"
              maxlength="40"
              aria-label="Edit tag name"
              class="h-6.5 w-full rounded border border-border-strong bg-surface px-1.5 text-xs text-ink focus:border-accent focus:outline-none"
              @keydown.escape.prevent="cancelEdit"
            />
            <div class="mt-1.5 flex items-center gap-1">
              <button
                v-for="color in TAG_COLORS"
                :key="color"
                type="button"
                :aria-label="TAG_COLOR_STYLES[color].label"
                :class="[
                  'size-3.5 rounded-full cursor-pointer',
                  TAG_COLOR_STYLES[color].dot,
                  editColor === color
                    ? 'ring-2 ring-offset-1 ring-offset-surface ' +
                      TAG_COLOR_STYLES[color].activeRing
                    : 'opacity-70 hover:opacity-100',
                ]"
                @click="editColor = color"
              />
            </div>
            <div class="mt-1.5 flex justify-end gap-1">
              <button
                type="button"
                class="rounded px-1.5 py-0.5 text-[10px] text-ink-muted hover:text-ink cursor-pointer"
                @click="cancelEdit"
              >
                Cancel
              </button>
              <button
                type="submit"
                class="inline-flex items-center gap-0.5 rounded bg-accent px-2 py-0.5 text-[10px] font-semibold text-white dark:text-slate-950 cursor-pointer"
              >
                <Check class="size-2.5" :stroke-width="2.5" aria-hidden="true" />
                Save
              </button>
            </div>
          </form>

          <!-- Standard Tag Filter Row -->
          <div
            v-else
            :class="[
              'group flex items-center gap-1 rounded-md px-1.5 py-1 transition-colors',
              tagsStore.activeFilterTagIds.includes(tag.id)
                ? 'bg-accent-soft text-accent'
                : 'text-ink-secondary hover:bg-surface-subtle hover:text-ink',
            ]"
          >
            <button
              type="button"
              :aria-pressed="tagsStore.activeFilterTagIds.includes(tag.id)"
              class="flex min-w-0 flex-1 items-center gap-2 text-left cursor-pointer"
              @click="tagsStore.toggleFilterTag(tag.id)"
            >
              <span
                :class="['size-2 shrink-0 rounded-full', TAG_COLOR_STYLES[tag.color].dot]"
                aria-hidden="true"
              />
              <span
                :class="[
                  'truncate',
                  tagsStore.activeFilterTagIds.includes(tag.id) ? 'font-semibold' : 'font-medium',
                ]"
              >
                {{ tag.name }}
              </span>
            </button>

            <!-- Quick toggle on checked rows when selection active -->
            <button
              v-if="selectedFingerprints.length > 0"
              type="button"
              :title="
                selectedTriState?.[tag.id]?.state === 'all'
                  ? `Remove '${tag.name}' from ${selectedFingerprints.length} selected`
                  : `Add '${tag.name}' to ${selectedFingerprints.length} selected`
              "
              :aria-label="
                selectedTriState?.[tag.id]?.state === 'all'
                  ? `Remove tag ${tag.name} from ${selectedFingerprints.length} selected records`
                  : `Add tag ${tag.name} to ${selectedFingerprints.length} selected records`
              "
              :class="[
                'inline-flex size-5 shrink-0 items-center justify-center rounded cursor-pointer',
                selectedTriState?.[tag.id]?.state === 'all'
                  ? 'text-danger opacity-85 hover:bg-danger-soft hover:opacity-100'
                  : 'text-accent opacity-85 hover:bg-accent hover:text-white dark:hover:text-slate-950',
              ]"
              @click.stop="toggleTagOnSelected(tag)"
            >
              <Minus
                v-if="selectedTriState?.[tag.id]?.state === 'all'"
                class="size-3"
                :stroke-width="2.25"
                aria-hidden="true"
              />
              <Plus v-else class="size-3" :stroke-width="2.25" aria-hidden="true" />
            </button>

            <!-- Hover edit / delete -->
            <div
              class="hidden shrink-0 items-center gap-0.5 group-hover:flex group-focus-within:flex"
            >
              <button
                type="button"
                :aria-label="`Edit tag ${tag.name}`"
                title="Rename / recolor"
                class="inline-flex size-5 items-center justify-center rounded text-ink-muted hover:bg-surface hover:text-ink cursor-pointer"
                @click.stop="startEdit(tag)"
              >
                <Pencil class="size-2.5" :stroke-width="2" aria-hidden="true" />
              </button>
              <button
                type="button"
                :aria-label="`Delete tag ${tag.name}`"
                title="Delete tag"
                class="inline-flex size-5 items-center justify-center rounded text-ink-muted hover:bg-danger-soft hover:text-danger cursor-pointer"
                @click.stop="tagsStore.deleteTag(tag.id)"
              >
                <Trash2 class="size-2.5" :stroke-width="2" aria-hidden="true" />
              </button>
            </div>

            <span class="shrink-0 font-mono text-[11px] tabular-nums opacity-75">
              {{ statementStats.perTag.get(tag.id) ?? 0 }}
            </span>
          </div>
        </li>
      </ul>
    </div>

    <!-- Footer -->
    <div
      class="flex flex-col gap-1.5 border-t border-border bg-surface-subtle/40 px-3 py-2 text-[10px] text-ink-muted"
    >
      <button
        type="button"
        title="Download CAMT.053 XML with embedded tags"
        class="inline-flex h-6.5 w-full items-center justify-center gap-1.5 rounded border border-border-strong bg-surface px-2 text-[11px] font-medium text-ink-secondary transition-colors hover:bg-surface-subtle hover:text-ink cursor-pointer"
        @click="emit('exportXml')"
      >
        <Download class="size-3" :stroke-width="1.75" aria-hidden="true" />
        <span>Export tagged XML</span>
      </button>

      <div class="flex items-center justify-between gap-2">
        <span>Saved locally</span>
        <div v-if="tagsStore.tagList.length > 0" class="flex items-center gap-1">
          <button
            v-if="confirmClearAll"
            type="button"
            class="rounded px-1.5 py-0.5 font-medium text-ink-muted hover:text-ink cursor-pointer"
            @click="confirmClearAll = false"
          >
            Cancel
          </button>
          <button
            type="button"
            :class="[
              'rounded px-1.5 py-0.5 font-semibold transition-colors cursor-pointer',
              confirmClearAll
                ? 'bg-danger text-white hover:opacity-90'
                : 'text-ink-muted hover:text-danger',
            ]"
            @click="handleClearAllClick"
          >
            {{ confirmClearAll ? 'Confirm wipe?' : 'Clear all' }}
          </button>
        </div>
      </div>
    </div>
  </aside>
</template>
