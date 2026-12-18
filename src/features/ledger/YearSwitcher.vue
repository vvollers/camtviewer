<script setup lang="ts">
import { Calendar, ChevronLeft, ChevronRight } from '@lucide/vue';
import { onBeforeUnmount, onMounted } from 'vue';
import type { YearSummary } from '@/stores/statements';

const props = defineProps<{
  years: readonly YearSummary[];
  activeYear: string | null;
  totalEntries: number;
}>();

const emit = defineEmits<{
  select: [year: string | null];
}>();

function stepYear(direction: -1 | 1): void {
  if (props.years.length < 2) return;
  const order: Array<string | null> = [null, ...props.years.map((y) => y.year)];
  const currentIdx = order.indexOf(props.activeYear);
  const nextIdx = (currentIdx + direction + order.length) % order.length;
  emit('select', order[nextIdx] ?? null);
}

function onKeyDown(event: KeyboardEvent): void {
  if (!event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
  if (event.key === 'ArrowLeft') {
    event.preventDefault();
    stepYear(-1);
  } else if (event.key === 'ArrowRight') {
    event.preventDefault();
    stepYear(1);
  }
}

onMounted(() => {
  window.addEventListener('keydown', onKeyDown);
});

onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKeyDown);
});
</script>

<template>
  <nav
    v-if="years.length > 1"
    aria-label="Fast year switcher"
    class="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-surface-subtle/50 px-4 py-1.5"
  >
    <div class="flex flex-wrap items-center gap-1.5">
      <span class="mr-1 inline-flex items-center gap-1 text-[11px] font-semibold text-ink-muted">
        <Calendar class="size-3.5" :stroke-width="1.75" aria-hidden="true" />
        Year
      </span>

      <button
        type="button"
        :aria-pressed="activeYear === null"
        :class="[
          'inline-flex h-6 items-center gap-1 rounded-full px-2.5 text-xs font-medium transition-colors cursor-pointer tabular-nums',
          activeYear === null
            ? 'bg-accent text-white dark:text-slate-950'
            : 'bg-surface text-ink-secondary border border-border hover:bg-surface-hover hover:text-ink',
        ]"
        @click="emit('select', null)"
      >
        <span>All</span>
        <span class="opacity-80">({{ totalEntries }})</span>
      </button>

      <button
        v-for="item in years"
        :key="item.year"
        type="button"
        :aria-pressed="activeYear === item.year"
        :class="[
          'inline-flex h-6 items-center gap-1 rounded-full px-2.5 font-mono text-xs font-medium transition-colors cursor-pointer tabular-nums',
          activeYear === item.year
            ? 'bg-accent text-white dark:text-slate-950'
            : 'bg-surface text-ink-secondary border border-border hover:bg-surface-hover hover:text-ink',
        ]"
        @click="emit('select', item.year)"
      >
        <span>{{ item.year }}</span>
        <span class="font-sans text-[11px] opacity-80">({{ item.entryCount }})</span>
      </button>
    </div>

    <div class="hidden items-center gap-1 text-[11px] text-ink-muted sm:flex">
      <button
        type="button"
        aria-label="Previous year (Alt+Left)"
        title="Previous year (Alt+Left)"
        class="inline-flex size-6 items-center justify-center rounded border border-border bg-surface text-ink-secondary hover:bg-surface-hover hover:text-ink cursor-pointer"
        @click="stepYear(-1)"
      >
        <ChevronLeft class="size-3.5" :stroke-width="1.75" aria-hidden="true" />
      </button>
      <button
        type="button"
        aria-label="Next year (Alt+Right)"
        title="Next year (Alt+Right)"
        class="inline-flex size-6 items-center justify-center rounded border border-border bg-surface text-ink-secondary hover:bg-surface-hover hover:text-ink cursor-pointer"
        @click="stepYear(1)"
      >
        <ChevronRight class="size-3.5" :stroke-width="1.75" aria-hidden="true" />
      </button>
      <span class="ml-1 font-mono text-[10px]">Alt+←/→</span>
    </div>
  </nav>
</template>
