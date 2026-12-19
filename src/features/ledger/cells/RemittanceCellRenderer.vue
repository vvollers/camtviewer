<script setup lang="ts">
import type { ICellRendererParams } from 'ag-grid-enterprise';
import { computed } from 'vue';
import type { LedgerRow } from '../types';

const props = defineProps<{
  params: ICellRendererParams<LedgerRow>;
}>();

const text = computed(() => props.params.data?.primaryRemittance ?? '');

const structuredRef = computed(() => props.params.data?.structuredRef ?? '');
</script>

<template>
  <div v-if="params.data" class="flex h-full min-w-0 items-center gap-2">
    <span class="truncate text-[13px] text-ink-secondary" :title="text">
      {{ text }}
    </span>
    <span
      v-if="structuredRef"
      class="shrink-0 rounded border border-border bg-surface-subtle px-1.5 py-0.5 font-mono text-[11px] text-ink-secondary"
    >
      {{ structuredRef }}
    </span>
  </div>
</template>
