<script setup lang="ts">
import type { ICellRendererParams } from 'ag-grid-enterprise';
import type { LedgerRow } from '../types';

defineProps<{
  params: ICellRendererParams<LedgerRow>;
}>();
</script>

<template>
  <div v-if="params.data" class="flex h-full min-w-0 flex-col justify-center leading-tight">
    <span class="truncate text-[13px] font-medium text-ink">
      {{ params.data.categoryLabel }}
    </span>
    <span v-if="params.data.bkTxCdRaw" class="truncate font-mono text-[11px] text-ink-muted">
      {{ params.data.bkTxCdRaw }}
    </span>
  </div>
</template>
