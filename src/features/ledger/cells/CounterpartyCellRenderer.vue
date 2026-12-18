<script setup lang="ts">
import type { ICellRendererParams } from 'ag-grid-enterprise';
import { computed } from 'vue';
import type { LedgerGridContext, LedgerRow } from '../types';

const props = defineProps<{
  params: ICellRendererParams<LedgerRow>;
}>();

const isPrivacy = computed(() => Boolean((props.params.context as LedgerGridContext)?.privacyMode));

const isGroupOrTotal = computed(() =>
  Boolean(props.params.node?.group || props.params.node?.footer || props.params.node?.rowPinned),
);

const primaryText = computed(() => {
  if (isGroupOrTotal.value) {
    return props.params.valueFormatted ?? String(props.params.value ?? '');
  }
  const data = props.params.data;
  if (!data) return '';
  if (isPrivacy.value) {
    return data.isBatch ? 'Redacted Batch' : 'Redacted Counterparty';
  }
  return data.counterpartyName;
});

const subtitleText = computed(() => {
  if (isGroupOrTotal.value) return '';
  const data = props.params.data;
  if (!data) return '';
  if (isPrivacy.value) {
    return data.isBatch ? `${data.batchCount} child transactions` : '•••• •••• •••• ••••';
  }
  return data.counterpartySubtitle;
});

const isIbanSubtitle = computed(() => {
  const data = props.params.data;
  return Boolean(data && !data.isBatch && data.counterpartyIban);
});
</script>

<template>
  <div class="flex h-full min-w-0 flex-col justify-center leading-tight">
    <div class="truncate text-[13px] font-semibold text-ink">
      {{ primaryText }}
    </div>
    <div
      v-if="subtitleText"
      :class="['truncate text-[11px] text-ink-muted', isIbanSubtitle ? 'font-mono' : '']"
    >
      {{ subtitleText }}
    </div>
  </div>
</template>
