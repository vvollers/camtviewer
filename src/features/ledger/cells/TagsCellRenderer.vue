<script setup lang="ts">
import { Plus } from '@lucide/vue';
import type { ICellRendererParams } from 'ag-grid-enterprise';
import { computed, shallowRef } from 'vue';
import TagPill from '@/features/tags/TagPill.vue';
import { useTagsStore } from '@/stores/tags';
import type { TagDefinition } from '@/utils/tagStorage';
import type { LedgerGridContext, LedgerRow } from '../types';

const props = defineProps<{
  params: ICellRendererParams<LedgerRow>;
}>();

const tagsStore = useTagsStore();
const cellParams = shallowRef<ICellRendererParams<LedgerRow>>(props.params);

function refresh(nextParams: ICellRendererParams<LedgerRow>): boolean {
  cellParams.value = nextParams;
  return true;
}

defineExpose({ refresh });

const isGroupOrTotal = computed(() =>
  Boolean(
    cellParams.value.node?.group ||
    cellParams.value.node?.footer ||
    cellParams.value.node?.rowPinned,
  ),
);

const rowData = computed(() => cellParams.value.data);
const ctx = computed(() => cellParams.value.context as LedgerGridContext | undefined);

const tags = computed<readonly TagDefinition[]>(() => {
  if (isGroupOrTotal.value || !rowData.value) return [];
  return tagsStore.getEntryTags(rowData.value.fingerprint);
});

const visibleTags = computed(() => tags.value.slice(0, 2));
const hiddenCount = computed(() => Math.max(0, tags.value.length - 2));
const hiddenTooltip = computed(() =>
  tags.value
    .slice(2)
    .map((t) => t.name)
    .join(', '),
);

function openTagEditor(): void {
  if (!rowData.value) return;
  ctx.value?.openRowTagEditor(rowData.value.id, rowData.value.fingerprint);
}
</script>

<template>
  <div v-if="!isGroupOrTotal && rowData" class="flex h-full min-w-0 items-center gap-1">
    <div v-if="tags.length > 0" class="flex min-w-0 flex-1 items-center gap-1 overflow-hidden">
      <TagPill v-for="tag in visibleTags" :key="tag.id" :tag="tag" compact />
      <span
        v-if="hiddenCount > 0"
        :title="hiddenTooltip"
        class="inline-flex h-5 shrink-0 items-center rounded-full border border-border bg-surface-subtle px-1.5 font-mono text-[10px] font-medium text-ink-muted tabular-nums"
      >
        +{{ hiddenCount }}
      </span>
    </div>
    <button
      type="button"
      data-tag-action="edit-row-tags"
      :aria-label="
        tags.length > 0
          ? `Edit tags for ${rowData.counterpartyName || 'record'}`
          : `Add tag to ${rowData.counterpartyName || 'record'}`
      "
      title="Add or edit tags (T)"
      class="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-dashed border-border-strong text-ink-muted opacity-75 hover:border-accent hover:bg-accent-soft hover:text-accent hover:opacity-100 focus:opacity-100 cursor-pointer"
      @mousedown.stop.prevent
      @click.stop="openTagEditor"
    >
      <Plus class="size-3" :stroke-width="2" aria-hidden="true" />
    </button>
  </div>
</template>
