<script setup lang="ts">
import type { ICellRendererParams } from 'ag-grid-enterprise';
import { computed } from 'vue';
import UiBadge from '@/components/ui/UiBadge.vue';
import type { LedgerRow } from '../types';

const props = defineProps<{
  params: ICellRendererParams<LedgerRow>;
}>();

const statusTone = computed<'neutral' | 'warning' | 'accent'>(() => {
  const sts = props.params.data?.status;
  if (sts === 'PDNG') return 'warning';
  if (sts === 'INFO') return 'accent';
  return 'neutral';
});
</script>

<template>
  <div v-if="params.data" class="flex h-full items-center gap-1.5">
    <UiBadge :tone="statusTone" :pill="false" class="font-mono text-[11px]">
      {{ params.data.status }}
    </UiBadge>
    <UiBadge v-if="params.data.isBatch" tone="accent">
      Batch ({{ params.data.batchCount }})
    </UiBadge>
    <UiBadge v-if="params.data.isReversal" tone="warning"> Reversal </UiBadge>
  </div>
</template>
