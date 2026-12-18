<script setup lang="ts">
import { X } from '@lucide/vue';
import type {
  AutoGroupColumnDef,
  CellKeyDownEvent,
  ChartRef,
  ColDef,
  DefaultMenuItem,
  FindChangedEvent,
  GetContextMenuItemsParams,
  GridApi,
  GridReadyEvent,
  IAggFuncs,
  IDetailCellRendererParams,
  IsRowMaster,
  MenuItemDef,
  RowClickedEvent,
  SideBarDef,
  StatusPanelDef,
} from 'ag-grid-enterprise';
import { AgGridVue } from 'ag-grid-vue3';
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue';
import { formatMoneyEu, type CamtStatement } from '@/domain/camt053';
import { camtGridTheme } from '@/lib/agGrid';
import type { YearSummary } from '@/stores/statements';
import { normalizeIban, redactIban } from '@/utils/iban';
import { toLedgerRows } from './adapter';
import ExactRangeStatusPanel from './cells/ExactRangeStatusPanel.vue';
import { openChartPreset } from './chartPresets';
import { buildLedgerColumnDefs } from './columns';
import { exactSumAggFunc } from './exactAgg';
import LedgerToolbar, { type PillCounts } from './LedgerToolbar.vue';
import type {
  BatchChildRow,
  ChartPresetId,
  GroupPresetId,
  LedgerGridContext,
  LedgerRow,
  QuickFilterPill,
} from './types';
import YearSwitcher from './YearSwitcher.vue';

const props = defineProps<{
  statement: CamtStatement;
  selectedEntryId: string | null;
  availableYears: readonly YearSummary[];
  activeYear: string | null;
  privacyMode: boolean;
  isDark: boolean;
}>();

const emit = defineEmits<{
  selectEntry: [entryId: string | null];
  selectYear: [year: string | null];
}>();

const gridApi = shallowRef<GridApi<LedgerRow> | null>(null);
const toolbarRef = ref<InstanceType<typeof LedgerToolbar> | null>(null);
const chartContainerRef = ref<HTMLElement | null>(null);
const activeChartRef = shallowRef<ChartRef | null>(null);
const chartDockOpen = ref(false);

const quickFilterText = ref('');
const activePill = ref<QuickFilterPill>('all');
const groupPreset = ref<GroupPresetId>('flat');
const floatingFiltersEnabled = ref(true);
const advancedFilterEnabled = ref(false);
const findOpen = ref(false);
const findText = ref('');
const findMatchLabel = ref('');
const hasExternalOrColFilters = ref(false);

const rowData = computed(() => toLedgerRows(props.statement));

const columnDefs = computed<ColDef<LedgerRow>[]>(() =>
  buildLedgerColumnDefs(props.statement.currency),
);

const pillCounts = computed<PillCounts>(() => {
  const rows = rowData.value;
  let credits = 0;
  let debits = 0;
  let batches = 0;
  let reversals = 0;
  let pending = 0;
  for (const r of rows) {
    if (r.direction === 'Credit') credits += 1;
    else debits += 1;
    if (r.isBatch) batches += 1;
    if (r.isReversal) reversals += 1;
    if (r.status === 'PDNG') pending += 1;
  }
  return { all: rows.length, credits, debits, batches, reversals, pending };
});

const gridContext = computed<LedgerGridContext>(() => ({
  privacyMode: props.privacyMode,
  currency: props.statement.currency,
  bookedCount: props.statement.reconciliation.bookedCount,
  pendingCount: props.statement.reconciliation.pendingCount,
  totalCount: props.statement.entries.length,
}));

const defaultColDef = computed<ColDef<LedgerRow>>(() => ({
  sortable: true,
  resizable: true,
  filter: true,
  floatingFilter: floatingFiltersEnabled.value,
  enableValue: true,
}));

const autoGroupColumnDef: AutoGroupColumnDef<LedgerRow> = {
  headerName: 'Group',
  minWidth: 230,
  cellRendererParams: {
    suppressCount: false,
  },
};

const rowGroupPanelShow = computed<'always' | 'onlyWhenGrouping' | 'never'>(() =>
  groupPreset.value !== 'flat' ? 'always' : 'onlyWhenGrouping',
);

const aggFuncs: IAggFuncs<LedgerRow> = {
  exactSum: exactSumAggFunc,
};

const sideBar = computed<SideBarDef>(() => ({
  toolPanels: [
    {
      id: 'columns',
      labelDefault: 'Columns',
      labelKey: 'columns',
      iconKey: 'columns',
      toolPanel: 'agColumnsToolPanel',
    },
    ...(!advancedFilterEnabled.value
      ? [
          {
            id: 'filters',
            labelDefault: 'Filters',
            labelKey: 'filters',
            iconKey: 'filter',
            toolPanel: 'agFiltersToolPanel',
          },
        ]
      : []),
  ],
  defaultToolPanel: undefined,
}));

const statusBar: { statusPanels: StatusPanelDef[] } = {
  statusPanels: [
    {
      key: 'exactSummary',
      statusPanel: ExactRangeStatusPanel,
      align: 'left',
    },
  ],
};

const chartThemes = computed(() => (props.isDark ? ['ag-default-dark'] : ['ag-default']));

const popupParent = typeof document !== 'undefined' ? document.body : null;

const isRowMaster: IsRowMaster<LedgerRow> = (data) => Boolean(data && data.txDetails.length > 1);

const detailCellRendererParams = {
  detailGridOptions: {
    columnDefs: [
      {
        field: 'counterparty',
        headerName: 'Counterparty',
        flex: 1.1,
        minWidth: 160,
        valueFormatter: (p) =>
          props.privacyMode ? 'Redacted Counterparty' : String(p.value ?? ''),
      },
      {
        field: 'iban',
        headerName: 'IBAN',
        flex: 1.1,
        minWidth: 190,
        cellClass: 'font-mono text-xs',
        valueFormatter: (p) => {
          const val = String(p.value ?? '');
          if (!val) return '';
          return props.privacyMode ? redactIban(val) : val;
        },
      },
      {
        field: 'endToEndId',
        headerName: 'EndToEndId',
        width: 170,
        cellClass: 'font-mono text-xs',
        valueFormatter: (p) => (props.privacyMode ? '••••••' : String(p.value ?? '')),
      },
      {
        field: 'remittance',
        headerName: 'Remittance',
        flex: 1.4,
        minWidth: 180,
        valueFormatter: (p) => (props.privacyMode ? 'Redacted' : String(p.value ?? '')),
      },
      {
        field: 'signedNumber',
        headerName: 'Amount',
        width: 135,
        type: 'rightAligned',
        headerClass: 'ag-right-aligned-header',
        cellClass: 'font-mono font-semibold tabular-nums justify-end text-right',
        valueFormatter: (p) => {
          if (props.privacyMode) return '••••,••';
          return p.data
            ? formatMoneyEu(p.data.amount, { showSign: 'always', showCurrency: false })
            : '';
        },
      },
    ],
    defaultColDef: {
      resizable: true,
      sortable: true,
    },
    rowHeight: 34,
    headerHeight: 34,
  },
  getDetailRowData: (params) => {
    params.successCallback([...params.data.txDetails]);
  },
} as IDetailCellRendererParams<LedgerRow, BatchChildRow>;

function isExternalFilterPresent(): boolean {
  return activePill.value !== 'all';
}

function doesExternalFilterPass(node: { data?: LedgerRow }): boolean {
  const row = node.data;
  if (!row) return true;
  switch (activePill.value) {
    case 'credits':
      return row.direction === 'Credit';
    case 'debits':
      return row.direction === 'Debit';
    case 'batches':
      return row.isBatch;
    case 'reversals':
      return row.isReversal;
    case 'pending':
      return row.status === 'PDNG';
    default:
      return true;
  }
}

const hasActiveFilters = computed(
  () =>
    quickFilterText.value.trim().length > 0 ||
    activePill.value !== 'all' ||
    props.activeYear !== null ||
    hasExternalOrColFilters.value,
);

function syncYearFilterToGrid(): void {
  const api = gridApi.value;
  if (!api || api.isDestroyed()) return;

  const currentModel = api.getFilterModel() ?? {};
  if (props.activeYear && props.statement.years.includes(props.activeYear)) {
    api.setFilterModel({
      ...currentModel,
      bookingYear: {
        filterType: 'set',
        values: [props.activeYear],
      },
    });
  } else if ('bookingYear' in currentModel) {
    const nextModel = { ...currentModel };
    delete nextModel.bookingYear;
    api.setFilterModel(nextModel);
  }
}

function onGridReady(params: GridReadyEvent<LedgerRow>): void {
  gridApi.value = params.api;
  syncYearFilterToGrid();
}

function onFilterChanged(): void {
  const api = gridApi.value;
  if (!api) return;
  const model = api.getFilterModel() ?? {};
  const otherKeys = Object.keys(model).filter((k) => k !== 'bookingYear');
  hasExternalOrColFilters.value = otherKeys.length > 0 || Boolean(api.getAdvancedFilterModel());
}

function onRowClicked(event: RowClickedEvent<LedgerRow>): void {
  if (event.node.group || event.node.footer || event.node.rowPinned || !event.data) {
    return;
  }
  emit('selectEntry', event.data.id);
}

function onCellKeyDown(event: CellKeyDownEvent<LedgerRow>): void {
  const keyEvent = event.event as KeyboardEvent | undefined;
  if (keyEvent?.key === 'Enter' && event.data && !event.node.group && !event.node.rowPinned) {
    emit('selectEntry', event.data.id);
  }
}

function onFindChanged(event: FindChangedEvent): void {
  if (!event.findSearchValue) {
    findMatchLabel.value = '';
    return;
  }
  findMatchLabel.value = `${event.activeMatch?.numOverall ?? 0} / ${event.totalMatches}`;
}

function handleSelectPill(pill: QuickFilterPill): void {
  activePill.value = pill;
  gridApi.value?.onFilterChanged();
}

function handleGroupPreset(preset: GroupPresetId): void {
  groupPreset.value = preset;
  const api = gridApi.value;
  if (!api) return;

  const groupMap: Record<GroupPresetId, string[]> = {
    flat: [],
    month: ['bookingMonth'],
    'year-month': ['bookingYear', 'bookingMonth'],
    counterparty: ['counterpartyName'],
    category: ['categoryLabel'],
    direction: ['direction'],
  };

  api.setRowGroupColumns(groupMap[preset]);
  nextTick(() => {
    if (preset !== 'flat') {
      api.expandAll();
    } else {
      api.collapseAll();
    }
  });
}

function handleClearAllFilters(): void {
  quickFilterText.value = '';
  activePill.value = 'all';
  emit('selectYear', null);
  const api = gridApi.value;
  if (api) {
    api.setFilterModel(null);
    api.setAdvancedFilterModel(null);
    api.onFilterChanged();
  }
}

function handleResetView(): void {
  handleClearAllFilters();
  handleGroupPreset('flat');
  closeChartDock();
  findOpen.value = false;
  findText.value = '';
  gridApi.value?.resetColumnState();
}

async function handleOpenChart(preset: ChartPresetId): Promise<void> {
  if (props.privacyMode || !gridApi.value) return;
  closeChartDock();
  chartDockOpen.value = true;
  await nextTick();
  if (!chartContainerRef.value) return;
  const refObj = openChartPreset(
    gridApi.value,
    preset,
    chartContainerRef.value,
    props.statement.currency,
  );
  activeChartRef.value = refObj ?? null;
}

function closeChartDock(): void {
  if (activeChartRef.value) {
    activeChartRef.value.destroyChart();
    activeChartRef.value = null;
  }
  chartDockOpen.value = false;
}

function handleExportExcel(): void {
  gridApi.value?.exportDataAsExcel({
    fileName: `${props.statement.statementId || 'camt053-ledger'}.xlsx`,
    sheetName: 'Transactions',
  });
}

function handleExportCsv(): void {
  gridApi.value?.exportDataAsCsv({
    fileName: `${props.statement.statementId || 'camt053-ledger'}.csv`,
  });
}

function copyText(value: string): void {
  if (!value) return;
  void navigator.clipboard?.writeText(value);
}

function getContextMenuItems(
  params: GetContextMenuItemsParams<LedgerRow>,
): (DefaultMenuItem | MenuItemDef<LedgerRow>)[] {
  const row = params.node?.data;
  const custom: (DefaultMenuItem | MenuItemDef<LedgerRow>)[] = [];

  if (row) {
    custom.push({
      name: 'Inspect Transaction',
      action: () => emit('selectEntry', row.id),
    });

    if (row.counterpartyIban && !props.privacyMode) {
      custom.push({
        name: 'Copy Counterparty IBAN',
        action: () => copyText(normalizeIban(row.counterpartyIban)),
      });
    }

    if (row.endToEndId && !props.privacyMode) {
      custom.push({
        name: 'Copy End-to-End ID',
        action: () => copyText(row.endToEndId),
      });
    }

    if (!props.privacyMode) {
      custom.push({
        name: 'Copy Signed Amount',
        action: () =>
          copyText(
            formatMoneyEu(row.amount, {
              showSign: 'always',
              minusSign: 'ascii',
              showCurrency: false,
            }),
          ),
      });
    }
    custom.push('separator');
  }

  return [...custom, 'copy', 'copyWithHeaders', 'separator', 'chartRange', 'export'];
}

function toggleFind(): void {
  findOpen.value = !findOpen.value;
  if (findOpen.value) {
    nextTick(() => toolbarRef.value?.focusFindInput());
  } else {
    findText.value = '';
    findMatchLabel.value = '';
  }
}

function onGlobalKeyDown(event: KeyboardEvent): void {
  const target = event.target as HTMLElement | null;
  const isInput =
    target?.tagName === 'INPUT' ||
    target?.tagName === 'TEXTAREA' ||
    target?.tagName === 'SELECT' ||
    Boolean(target?.isContentEditable);

  if (event.key === '/' && !isInput && !event.ctrlKey && !event.metaKey && !event.altKey) {
    event.preventDefault();
    toolbarRef.value?.focusQuickFilter();
    return;
  }

  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'f') {
    event.preventDefault();
    if (!findOpen.value) {
      findOpen.value = true;
    }
    nextTick(() => toolbarRef.value?.focusFindInput());
    return;
  }

  if (event.key === 'Escape' && findOpen.value) {
    findOpen.value = false;
    findText.value = '';
    findMatchLabel.value = '';
  }
}

watch(
  () => props.activeYear,
  () => {
    syncYearFilterToGrid();
  },
);

watch(
  () => props.statement.id,
  () => {
    activePill.value = 'all';
    closeChartDock();
    nextTick(() => syncYearFilterToGrid());
  },
);

watch(
  () => props.privacyMode,
  (redacted) => {
    if (redacted) {
      closeChartDock();
    }
    gridApi.value?.refreshCells({ force: true });
    gridApi.value?.redrawRows();
    const statusComp = gridApi.value?.getStatusPanel('exactSummary') as
      { refresh?: () => void } | undefined;
    statusComp?.refresh?.();
  },
);

watch(
  () => props.selectedEntryId,
  (entryId) => {
    const api = gridApi.value;
    if (!api || api.isDestroyed()) return;
    if (!entryId) {
      api.deselectAll();
      return;
    }
    const node = api.getRowNode(entryId);
    if (node && !node.isSelected()) {
      node.setSelected(true, true);
    }
  },
);

onMounted(() => {
  window.addEventListener('keydown', onGlobalKeyDown);
});

onBeforeUnmount(() => {
  window.removeEventListener('keydown', onGlobalKeyDown);
  closeChartDock();
});
</script>

<template>
  <section aria-label="Transaction ledger" class="flex min-h-0 min-w-0 flex-1 flex-col bg-surface">
    <YearSwitcher
      :years="availableYears"
      :active-year="activeYear"
      :total-entries="statement.entries.length"
      @select="emit('selectYear', $event)"
    />

    <LedgerToolbar
      ref="toolbarRef"
      :quick-filter="quickFilterText"
      :active-pill="activePill"
      :pill-counts="pillCounts"
      :group-preset="groupPreset"
      :floating-filters="floatingFiltersEnabled"
      :advanced-filter="advancedFilterEnabled"
      :find-open="findOpen"
      :find-text="findText"
      :find-match-label="findMatchLabel"
      :has-active-filters="hasActiveFilters"
      :privacy-mode="privacyMode"
      @update:quick-filter="quickFilterText = $event"
      @update:find-text="findText = $event"
      @select-pill="handleSelectPill"
      @select-group-preset="handleGroupPreset"
      @expand-all-groups="gridApi?.expandAll()"
      @collapse-all-groups="gridApi?.collapseAll()"
      @toggle-floating-filters="floatingFiltersEnabled = !floatingFiltersEnabled"
      @toggle-advanced-filter="advancedFilterEnabled = !advancedFilterEnabled"
      @toggle-find="toggleFind"
      @find-next="gridApi?.findNext()"
      @find-previous="gridApi?.findPrevious()"
      @open-chart="handleOpenChart"
      @export-excel="handleExportExcel"
      @export-csv="handleExportCsv"
      @clear-all-filters="handleClearAllFilters"
      @reset-view="handleResetView"
    />

    <!-- Collapsible Integrated Chart Dock -->
    <div
      v-if="chartDockOpen && !privacyMode"
      class="relative border-b border-border bg-surface-subtle/30 p-3"
    >
      <div class="mb-1.5 flex items-center justify-between">
        <span class="text-xs font-semibold text-ink-secondary">
          Integrated Chart (AG Charts Enterprise)
        </span>
        <button
          type="button"
          aria-label="Close chart dock"
          class="inline-flex size-6 items-center justify-center rounded text-ink-muted hover:bg-surface-subtle hover:text-ink cursor-pointer"
          @click="closeChartDock"
        >
          <X class="size-3.5" :stroke-width="1.75" aria-hidden="true" />
        </button>
      </div>
      <div
        ref="chartContainerRef"
        class="h-[260px] w-full rounded border border-border bg-surface"
      />
    </div>

    <!-- AG Grid Enterprise Ledger -->
    <div class="camt-ledger-host min-h-[380px] w-full flex-1">
      <AgGridVue
        class="h-full w-full"
        :theme="camtGridTheme"
        :row-data="[...rowData]"
        :column-defs="columnDefs"
        :default-col-def="defaultColDef"
        :auto-group-column-def="autoGroupColumnDef"
        :get-row-id="(p) => p.data.id"
        :context="gridContext"
        :quick-filter-text="quickFilterText"
        :cache-quick-filter="true"
        :include-hidden-columns-in-quick-filter="true"
        :find-search-value="findText"
        :enable-advanced-filter="advancedFilterEnabled"
        :include-hidden-columns-in-advanced-filter="true"
        :is-external-filter-present="isExternalFilterPresent"
        :does-external-filter-pass="doesExternalFilterPass"
        :row-group-panel-show="rowGroupPanelShow"
        :group-total-row="'bottom'"
        :grand-total-row="'pinnedBottom'"
        :agg-funcs="aggFuncs"
        :master-detail="true"
        :is-row-master="isRowMaster"
        :detail-cell-renderer-params="detailCellRendererParams"
        :detail-row-auto-height="true"
        :side-bar="sideBar"
        :cell-selection="true"
        :row-selection="{ mode: 'singleRow', checkboxes: false, enableClickSelection: true }"
        :status-bar="statusBar"
        :enable-charts="true"
        :chart-themes="chartThemes"
        :popup-parent="popupParent"
        :get-context-menu-items="getContextMenuItems"
        :animate-rows="false"
        @grid-ready="onGridReady"
        @filter-changed="onFilterChanged"
        @row-clicked="onRowClicked"
        @cell-key-down="onCellKeyDown"
        @find-changed="onFindChanged"
      />
    </div>
  </section>
</template>

<style scoped>
.camt-ledger-host :deep(.ag-row-selected) {
  box-shadow: inset 2px 0 0 0 var(--accent-base);
}

.camt-ledger-host :deep(.ag-status-bar) {
  padding-inline: 14px;
  font-size: 12px;
}

.camt-ledger-host :deep(.ag-status-bar-left) {
  width: 100%;
}

.camt-ledger-host :deep(.ag-details-row) {
  padding: 10px 18px;
}
</style>
