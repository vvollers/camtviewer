<script setup lang="ts">
import type { IStatusPanelParams } from 'ag-grid-enterprise';
import { onBeforeUnmount, onMounted, ref } from 'vue';
import { formatMoneyEu } from '@/domain/camt053';
import { sumSelectedRangesExact, type RangeExactSummary } from '../exactAgg';
import type { LedgerGridContext, LedgerRow } from '../types';

const props = defineProps<{
  params: IStatusPanelParams<LedgerRow>;
}>();

const displayedRows = ref(0);
const bookedCount = ref(0);
const pendingCount = ref(0);
const rangeSummary = ref<RangeExactSummary>({
  cellCount: 0,
  monetaryCount: 0,
  sum: null,
  mixedCurrencies: false,
});

function refresh(): void {
  const api = props.params.api;
  const ctx = props.params.context as LedgerGridContext | undefined;
  displayedRows.value = api.getDisplayedRowCount();
  bookedCount.value = ctx?.bookedCount ?? 0;
  pendingCount.value = ctx?.pendingCount ?? 0;
  rangeSummary.value = sumSelectedRangesExact(api);
}

const isPrivacy = () => Boolean((props.params.context as LedgerGridContext)?.privacyMode);

onMounted(() => {
  refresh();
  const api = props.params.api;
  api.addEventListener('modelUpdated', refresh);
  api.addEventListener('rowDataUpdated', refresh);
  api.addEventListener('cellSelectionChanged', refresh);
});

onBeforeUnmount(() => {
  const api = props.params.api;
  if (!api.isDestroyed()) {
    api.removeEventListener('modelUpdated', refresh);
    api.removeEventListener('rowDataUpdated', refresh);
    api.removeEventListener('cellSelectionChanged', refresh);
  }
});

function formattedRangeSum(): string {
  const s = rangeSummary.value;
  if (!s.sum) return '';
  if (isPrivacy()) return `••••,•• ${s.sum.currency}`;
  return formatMoneyEu(s.sum, { showSign: 'always', showCurrency: true });
}
</script>

<template>
  <div
    class="flex w-full items-center justify-between gap-4 py-1 text-xs text-ink-muted tabular-nums"
  >
    <div class="flex items-center gap-2">
      <span>
        Rows: <strong class="font-semibold text-ink">{{ displayedRows }}</strong>
      </span>
      <span aria-hidden="true">·</span>
      <span>
        Booked: <strong class="font-semibold text-ink">{{ bookedCount }}</strong>
      </span>
      <template v-if="pendingCount > 0">
        <span aria-hidden="true">·</span>
        <span>
          Pending: <strong class="font-semibold text-warning">{{ pendingCount }}</strong>
        </span>
      </template>
    </div>

    <div class="flex items-center gap-2">
      <template v-if="rangeSummary.monetaryCount > 0 && rangeSummary.sum">
        <span>
          Selected Range ({{ rangeSummary.monetaryCount }}): Exact Sum
          <strong class="font-mono font-semibold text-ink">{{ formattedRangeSum() }}</strong>
        </span>
        <span aria-hidden="true">·</span>
      </template>
      <template v-else-if="rangeSummary.mixedCurrencies">
        <span class="text-warning">Selected Range: Mixed currencies</span>
        <span aria-hidden="true">·</span>
      </template>
      <span class="text-ink-muted">AG Grid Enterprise</span>
    </div>
  </div>
</template>
