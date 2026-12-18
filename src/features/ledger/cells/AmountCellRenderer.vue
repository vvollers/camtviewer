<script setup lang="ts">
import type { ICellRendererParams } from 'ag-grid-enterprise';
import { computed } from 'vue';
import { formatMoneyEu, type MoneyAmount } from '@/domain/camt053';
import { isExactAggResult } from '../exactAgg';
import type { LedgerGridContext, LedgerRow } from '../types';

const props = defineProps<{
  params: ICellRendererParams<LedgerRow>;
}>();

const isPrivacy = computed(() => Boolean((props.params.context as LedgerGridContext)?.privacyMode));

const isAggregateRow = computed(() =>
  Boolean(props.params.node?.group || props.params.node?.footer || props.params.node?.rowPinned),
);

const exactMoney = computed<MoneyAmount | null>(() => {
  if (isExactAggResult(props.params.value)) {
    return props.params.value.money;
  }
  const data = props.params.data;
  if (!data) return null;
  const colId = props.params.column?.getColId();
  if (colId === 'signedNumber') return data.amount;
  return null;
});

const formatted = computed(() => {
  if (isPrivacy.value) {
    return '••••,••';
  }
  if (exactMoney.value) {
    return formatMoneyEu(exactMoney.value, {
      showSign: 'always',
      showCurrency: false,
    });
  }
  if (props.params.valueFormatted) {
    return props.params.valueFormatted;
  }
  return '';
});

const isPositive = computed(() => {
  if (exactMoney.value) return exactMoney.value.minorUnits > 0n;
  return typeof props.params.value === 'number' && props.params.value > 0;
});
</script>

<template>
  <div
    :class="[
      'flex h-full w-full items-center justify-end font-mono text-[13px] tabular-nums',
      isAggregateRow ? 'font-bold' : 'font-semibold',
      !isPrivacy && isPositive ? 'text-credit' : 'text-ink',
    ]"
  >
    {{ formatted }}
  </div>
</template>
