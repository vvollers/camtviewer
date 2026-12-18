<script setup lang="ts">
import type { ICellRendererParams } from 'ag-grid-enterprise';
import { computed } from 'vue';
import type { LedgerGridContext, LedgerRow } from '../types';

const props = defineProps<{
  params: ICellRendererParams<LedgerRow>;
}>();

const isPrivacy = computed(() => Boolean((props.params.context as LedgerGridContext)?.privacyMode));

const text = computed(() => {
  const data = props.params.data;
  if (!data) return '';
  if (isPrivacy.value) return 'Redacted remittance reference';
  return data.primaryRemittance;
});

const structuredRef = computed(() => {
  const data = props.params.data;
  if (!data || !data.structuredRef) return '';
  if (isPrivacy.value) return 'RF••••••';
  return data.structuredRef;
});
</script>

<template>
  <div v-if="params.data" class="flex h-full min-w-0 items-center gap-2">
    <span class="truncate text-[13px] text-ink-secondary" :title="isPrivacy ? undefined : text">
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
