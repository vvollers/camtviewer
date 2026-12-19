<script setup lang="ts">
import { CheckSquare, Minus, Plus, SlidersHorizontal, X } from '@lucide/vue';
import { onClickOutside } from '@vueuse/core';
import { computed, nextTick, ref } from 'vue';
import { useTagsStore } from '@/stores/tags';
import type { TagDefinition } from '@/utils/tagStorage';
import { TAG_COLOR_STYLES } from './tagColors';

const props = defineProps<{
  selectedFingerprints: readonly string[];
  filteredCount: number;
}>();

const emit = defineEmits<{
  openPalette: [scope: 'selected' | 'filtered'];
  selectAllFiltered: [];
  clearSelection: [];
}>();

const tagsStore = useTagsStore();

const activeMenu = ref<'add' | 'remove' | null>(null);
const barRef = ref<HTMLElement | null>(null);
const addInputRef = ref<HTMLInputElement | null>(null);
const addQuery = ref('');

onClickOutside(barRef, () => {
  activeMenu.value = null;
});

const selectedCount = computed(() => props.selectedFingerprints.length);

const triState = computed(() => {
  void tagsStore.mutationVersion;
  return tagsStore.computeTriState(props.selectedFingerprints);
});

const filteredAddTags = computed<readonly TagDefinition[]>(() => {
  const q = addQuery.value.trim().toLowerCase();
  if (!q) return tagsStore.tagList;
  return tagsStore.tagList.filter((t) => t.name.toLowerCase().includes(q));
});

const canCreateInline = computed(() => {
  const q = addQuery.value.trim();
  return q.length > 0 && !tagsStore.findTagByName(q);
});

const removableTags = computed<readonly { tag: TagDefinition; count: number }[]>(() => {
  const list: { tag: TagDefinition; count: number }[] = [];
  for (const tag of tagsStore.tagList) {
    const info = triState.value[tag.id];
    if (info && info.count > 0) {
      list.push({ tag, count: info.count });
    }
  }
  return list;
});

function toggleMenu(menu: 'add' | 'remove'): void {
  if (activeMenu.value === menu) {
    activeMenu.value = null;
    return;
  }
  activeMenu.value = menu;
  if (menu === 'add') {
    addQuery.value = '';
    nextTick(() => addInputRef.value?.focus());
  }
}

function quickAddTag(tagId: string): void {
  tagsStore.addTagsToEntries(props.selectedFingerprints, [tagId]);
  activeMenu.value = null;
}

function createAndQuickAdd(): void {
  const created = tagsStore.createTag(addQuery.value);
  if (!created) return;
  tagsStore.addTagsToEntries(props.selectedFingerprints, [created.id]);
  addQuery.value = '';
  activeMenu.value = null;
}

function quickRemoveTag(tagId: string): void {
  tagsStore.removeTagsFromEntries(props.selectedFingerprints, [tagId]);
  activeMenu.value = null;
}
</script>

<template>
  <div
    v-if="selectedCount > 0"
    ref="barRef"
    role="region"
    aria-label="Bulk tag actions for selected records"
    class="absolute bottom-11 left-1/2 z-30 -translate-x-1/2"
  >
    <!-- Anchored + Add Popover -->
    <div
      v-if="activeMenu === 'add'"
      role="dialog"
      aria-label="Add tag to selected records"
      class="absolute bottom-full left-0 mb-2 w-64 rounded-lg border border-border-strong bg-surface p-2 shadow-xl"
    >
      <input
        ref="addInputRef"
        v-model="addQuery"
        type="text"
        maxlength="40"
        aria-label="Search or create tag to add"
        placeholder="Search or create tag…"
        class="h-7 w-full rounded border border-border-strong bg-surface px-2 text-xs text-ink placeholder:text-ink-muted focus:border-accent focus:outline-none"
        @keydown.enter.prevent="
          canCreateInline
            ? createAndQuickAdd()
            : filteredAddTags[0] && quickAddTag(filteredAddTags[0].id)
        "
        @keydown.escape.prevent="activeMenu = null"
      />
      <div class="mt-1.5 max-h-48 overflow-y-auto space-y-0.5">
        <button
          v-if="canCreateInline"
          type="button"
          class="flex w-full items-center gap-1.5 rounded px-2 py-1.5 text-left text-xs font-medium text-accent hover:bg-accent-soft cursor-pointer"
          @click="createAndQuickAdd"
        >
          <Plus class="size-3.5 shrink-0" :stroke-width="2" aria-hidden="true" />
          <span class="truncate">Create &amp; add &ldquo;{{ addQuery.trim() }}&rdquo;</span>
        </button>
        <button
          v-for="tag in filteredAddTags"
          :key="tag.id"
          type="button"
          class="flex w-full items-center justify-between gap-2 rounded px-2 py-1.5 text-left text-xs text-ink-secondary hover:bg-surface-subtle hover:text-ink cursor-pointer"
          @click="quickAddTag(tag.id)"
        >
          <span class="flex min-w-0 items-center gap-2">
            <span
              :class="['size-2 shrink-0 rounded-full', TAG_COLOR_STYLES[tag.color].dot]"
              aria-hidden="true"
            />
            <span class="truncate font-medium text-ink">{{ tag.name }}</span>
          </span>
          <span class="shrink-0 font-mono text-[10px] text-ink-muted tabular-nums">
            {{ triState[tag.id]?.count ?? 0 }}/{{ selectedCount }}
          </span>
        </button>
        <p
          v-if="filteredAddTags.length === 0 && !canCreateInline"
          class="px-2 py-3 text-center text-[11px] text-ink-muted"
        >
          Type a name to create a tag.
        </p>
      </div>
    </div>

    <!-- Anchored - Remove Popover -->
    <div
      v-if="activeMenu === 'remove'"
      role="dialog"
      aria-label="Remove tag from selected records"
      class="absolute bottom-full left-16 mb-2 w-60 rounded-lg border border-border-strong bg-surface p-2 shadow-xl"
    >
      <div class="px-2 py-1 text-[10px] font-semibold tracking-wider text-ink-muted uppercase">
        Remove from {{ selectedCount }} selected
      </div>
      <div class="mt-1 max-h-48 overflow-y-auto space-y-0.5">
        <p v-if="removableTags.length === 0" class="px-2 py-2.5 text-xs text-ink-muted">
          None of the selected records have tags yet.
        </p>
        <button
          v-for="item in removableTags"
          :key="item.tag.id"
          type="button"
          class="flex w-full items-center justify-between gap-2 rounded px-2 py-1.5 text-left text-xs text-ink-secondary hover:bg-danger-soft hover:text-danger cursor-pointer"
          @click="quickRemoveTag(item.tag.id)"
        >
          <span class="flex min-w-0 items-center gap-2">
            <span
              :class="['size-2 shrink-0 rounded-full', TAG_COLOR_STYLES[item.tag.color].dot]"
              aria-hidden="true"
            />
            <span class="truncate font-medium">{{ item.tag.name }}</span>
          </span>
          <span class="shrink-0 font-mono text-[10px] tabular-nums opacity-80">
            {{ item.count }}/{{ selectedCount }}
          </span>
        </button>
      </div>
    </div>

    <!-- Main Floating Pill -->
    <div
      class="flex flex-wrap items-center gap-1.5 rounded-full border border-accent/60 bg-surface px-3 py-1.5 text-xs shadow-xl"
    >
      <span class="px-1 font-semibold text-ink tabular-nums"> {{ selectedCount }} selected </span>

      <span class="h-4 w-px bg-border" aria-hidden="true" />

      <button
        type="button"
        :aria-expanded="activeMenu === 'add'"
        class="inline-flex h-7 items-center gap-1 rounded-full bg-accent px-2.5 text-xs font-semibold text-white transition-colors hover:bg-accent-hover dark:text-slate-950 cursor-pointer"
        @click="toggleMenu('add')"
      >
        <Plus class="size-3.5" :stroke-width="2" aria-hidden="true" />
        Add tag
      </button>

      <button
        type="button"
        :aria-expanded="activeMenu === 'remove'"
        :disabled="removableTags.length === 0"
        class="inline-flex h-7 items-center gap-1 rounded-full border border-border-strong bg-surface px-2.5 text-xs font-medium text-ink transition-colors hover:bg-surface-subtle disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
        @click="toggleMenu('remove')"
      >
        <Minus class="size-3.5" :stroke-width="2" aria-hidden="true" />
        Remove tag
      </button>

      <button
        type="button"
        title="Open tri-state tag editor (T)"
        class="inline-flex h-7 items-center gap-1 rounded-full border border-border-strong bg-surface px-2.5 text-xs font-medium text-ink-secondary transition-colors hover:bg-surface-subtle hover:text-ink cursor-pointer"
        @click="
          activeMenu = null;
          emit('openPalette', 'selected');
        "
      >
        <SlidersHorizontal class="size-3" :stroke-width="1.75" aria-hidden="true" />
        Edit
        <kbd
          class="hidden rounded border border-border bg-surface-subtle px-1 font-mono text-[10px] text-ink-muted sm:inline"
        >
          T
        </kbd>
      </button>

      <button
        v-if="filteredCount > selectedCount"
        type="button"
        class="inline-flex h-7 items-center gap-1 rounded-full px-2 text-xs font-medium text-accent transition-colors hover:bg-accent-soft cursor-pointer tabular-nums"
        @click="emit('selectAllFiltered')"
      >
        <CheckSquare class="size-3.5" :stroke-width="1.75" aria-hidden="true" />
        Select {{ filteredCount }} filtered
      </button>

      <button
        type="button"
        aria-label="Clear row selection"
        title="Clear selection"
        class="inline-flex size-6 items-center justify-center rounded-full text-ink-muted hover:bg-surface-subtle hover:text-ink cursor-pointer"
        @click="
          activeMenu = null;
          emit('clearSelection');
        "
      >
        <X class="size-3.5" :stroke-width="1.75" aria-hidden="true" />
      </button>
    </div>
  </div>
</template>
