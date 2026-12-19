<script setup lang="ts">
import { RotateCcw, X } from '@lucide/vue';
import { onBeforeUnmount, watch } from 'vue';
import { useTagsStore } from '@/stores/tags';

const tagsStore = useTagsStore();
let dismissTimer: ReturnType<typeof setTimeout> | null = null;

function clearTimer(): void {
  if (dismissTimer) {
    clearTimeout(dismissTimer);
    dismissTimer = null;
  }
}

watch(
  () => tagsStore.lastToast?.id,
  (id) => {
    clearTimer();
    if (id !== undefined) {
      dismissTimer = setTimeout(() => {
        tagsStore.dismissToast();
      }, 6500);
    }
  },
);

onBeforeUnmount(() => {
  clearTimer();
});
</script>

<template>
  <Teleport to="body">
    <div
      v-if="tagsStore.lastToast"
      role="status"
      aria-label="Tag action notification"
      aria-live="polite"
      class="fixed right-4 bottom-4 z-50 flex items-center gap-2.5 rounded-lg border border-border-strong bg-surface px-3.5 py-2 text-xs text-ink shadow-lg"
    >
      <span class="font-medium">{{ tagsStore.lastToast.message }}</span>
      <button
        v-if="tagsStore.lastToast.canUndo"
        type="button"
        class="inline-flex items-center gap-1 rounded-md border border-accent/40 bg-accent-soft px-2 py-1 text-xs font-semibold text-accent transition-colors hover:bg-accent hover:text-white dark:hover:text-slate-950 cursor-pointer"
        @click="tagsStore.undo()"
      >
        <RotateCcw class="size-3" :stroke-width="2" aria-hidden="true" />
        Undo
      </button>
      <button
        type="button"
        aria-label="Dismiss notification"
        class="inline-flex size-5 items-center justify-center rounded text-ink-muted hover:bg-surface-subtle hover:text-ink cursor-pointer"
        @click="tagsStore.dismissToast()"
      >
        <X class="size-3.5" :stroke-width="1.75" aria-hidden="true" />
      </button>
    </div>
  </Teleport>
</template>
