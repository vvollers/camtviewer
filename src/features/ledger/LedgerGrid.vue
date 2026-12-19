<script setup lang="ts">
import { X } from '@lucide/vue';
import type {
  AutoGroupColumnDef,
  CellKeyDownEvent,
  ChartRef,
  ColDef,
  DefaultMenuItem,
  FilterOpenedEvent,
  FindChangedEvent,
  GetContextMenuItemsParams,
  GetRowIdParams,
  GridApi,
  GridReadyEvent,
  IAggFuncs,
  IDetailCellRendererParams,
  IsRowMaster,
  MenuItemDef,
  RowClassParams,
  RowClickedEvent,
  RowDoubleClickedEvent,
  RowSelectionOptions,
  SideBarDef,
  StatusPanelDef,
} from 'ag-grid-enterprise';
import { AgGridVue } from 'ag-grid-vue3';
import { useMediaQuery } from '@vueuse/core';
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue';
import { formatMoneyEu, type CamtStatement } from '@/domain/camt053';
import FloatingBulkBar from '@/features/tags/FloatingBulkBar.vue';
import TagCommandPalette, { type TagPaletteScope } from '@/features/tags/TagCommandPalette.vue';
import TagRail from '@/features/tags/TagRail.vue';
import TagUndoToast from '@/features/tags/TagUndoToast.vue';
import { camtGridTheme } from '@/lib/agGrid';
import type { YearSummary } from '@/stores/statements';
import { useTagsStore } from '@/stores/tags';
import { normalizeIban } from '@/utils/iban';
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
  isDark: boolean;
}>();

const emit = defineEmits<{
  selectEntry: [entryId: string | null];
  selectYear: [year: string | null];
  exportXml: [];
  openPdf: [entryId: string];
  editPdf: [entryId: string];
}>();

const tagsStore = useTagsStore();
const isDesktopRailDefault = useMediaQuery('(min-width: 1024px)');

const gridApi = shallowRef<GridApi<LedgerRow> | null>(null);
const toolbarRef = ref<InstanceType<typeof LedgerToolbar> | null>(null);
const tagRailRef = ref<InstanceType<typeof TagRail> | null>(null);
const chartContainerRef = ref<HTMLElement | null>(null);
const activeChartRef = shallowRef<ChartRef | null>(null);
const chartDockOpen = ref(false);

const tagRailOpen = ref(isDesktopRailDefault.value);
const tagPaletteOpen = ref(false);
const tagPaletteScope = ref<TagPaletteScope>('focused');
const paletteFocusedFingerprint = ref<string | null>(null);
const paletteFocusedLabel = ref('');

const selectedFingerprints = shallowRef<readonly string[]>([]);
const filteredCount = ref(0);
const paletteFilteredFingerprints = shallowRef<readonly string[]>([]);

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
/** Stable mutable-typed array ref for AG Grid so unrelated LedgerGrid re-renders never trigger setRowData. */
const gridRowData = computed<LedgerRow[]>(() => [...rowData.value]);
const statementFingerprints = computed<readonly string[]>(() =>
  props.statement.entries.map((e) => e.fingerprint),
);

function getRowId(params: GetRowIdParams<LedgerRow>): string {
  return params.data.id;
}

const columnDefs = computed<ColDef<LedgerRow>[]>(() =>
  buildLedgerColumnDefs(props.statement.currency),
);

const pillCounts = computed<PillCounts>(() => {
  void tagsStore.pdfLinksVersion;
  const rows = rowData.value;
  let credits = 0;
  let debits = 0;
  let batches = 0;
  let reversals = 0;
  let pending = 0;
  let pdf = 0;
  for (const r of rows) {
    if (r.direction === 'Credit') credits += 1;
    else debits += 1;
    if (r.isBatch) batches += 1;
    if (r.isReversal) reversals += 1;
    if (r.status === 'PDNG') pending += 1;
    if (tagsStore.hasPdfLink(r.fingerprint)) pdf += 1;
  }
  return { all: rows.length, credits, debits, batches, reversals, pending, pdf };
});

function collectFilteredFingerprints(): readonly string[] {
  const api = gridApi.value;
  if (!api || api.isDestroyed()) {
    return statementFingerprints.value;
  }
  const fps: string[] = [];
  api.forEachNodeAfterFilter((node) => {
    if (!node.group && node.data) {
      fps.push(node.data.fingerprint);
    }
  });
  return fps;
}

function openTagPaletteForRow(entryId: string, fingerprint: string): void {
  const row = rowData.value.find((r) => r.id === entryId);
  paletteFocusedFingerprint.value = fingerprint;
  paletteFocusedLabel.value = row
    ? `${row.counterpartyName || row.primaryRemittance} · ${row.bookingDate}`
    : '';
  paletteFilteredFingerprints.value = collectFilteredFingerprints();
  tagPaletteScope.value = 'focused';
  tagPaletteOpen.value = true;
}

function openTagPalette(scope: TagPaletteScope): void {
  const activeRow = resolveCurrentFocusedRow();
  paletteFocusedFingerprint.value = activeRow?.fingerprint ?? null;
  paletteFocusedLabel.value = activeRow
    ? `${activeRow.counterpartyName || activeRow.primaryRemittance} · ${activeRow.bookingDate}`
    : '';
  paletteFilteredFingerprints.value = collectFilteredFingerprints();
  tagPaletteScope.value = scope;
  tagPaletteOpen.value = true;
}

function resolveCurrentFocusedRow(): LedgerRow | undefined {
  if (props.selectedEntryId) {
    const inspected = rowData.value.find((r) => r.id === props.selectedEntryId);
    if (inspected) return inspected;
  }
  const focusedCell = gridApi.value?.getFocusedCell();
  if (focusedCell) {
    const node = gridApi.value?.getDisplayedRowAtIndex(focusedCell.rowIndex);
    if (node && !node.group && node.data) return node.data;
  }
  return undefined;
}

const gridContext = computed<LedgerGridContext>(() => ({
  currency: props.statement.currency,
  bookedCount: props.statement.reconciliation.bookedCount,
  pendingCount: props.statement.reconciliation.pendingCount,
  totalCount: props.statement.entries.length,
  getEntryTags: (fp) => tagsStore.getEntryTags(fp),
  getEntryTagNames: (fp) => tagsStore.getEntryTagNames(fp),
  openRowTagEditor: openTagPaletteForRow,
  openRowPdf: (entryId) => emit('openPdf', entryId),
}));

const rowSelection: RowSelectionOptions<LedgerRow> = {
  mode: 'multiRow',
  checkboxes: true,
  headerCheckbox: true,
  selectAll: 'filtered',
  groupSelects: 'filteredDescendants',
  enableClickSelection: false,
};

function getRowClass(params: RowClassParams<LedgerRow>): string[] {
  if (!params.data) return [];
  const classes: string[] = [];
  if (tagsStore.hasPdfLink(params.data.fingerprint)) {
    classes.push('camt-row-pdf-linked');
  }
  if (params.data.id === props.selectedEntryId) {
    classes.push('camt-row-inspected');
  }
  return classes;
}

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
      },
      {
        field: 'iban',
        headerName: 'IBAN',
        flex: 1.1,
        minWidth: 190,
        cellClass: 'font-mono text-xs',
      },
      {
        field: 'endToEndId',
        headerName: 'EndToEndId',
        width: 170,
        cellClass: 'font-mono text-xs',
      },
      {
        field: 'remittance',
        headerName: 'Remittance',
        flex: 1.4,
        minWidth: 180,
      },
      {
        field: 'signedNumber',
        headerName: 'Amount',
        width: 135,
        type: 'rightAligned',
        headerClass: 'ag-right-aligned-header',
        cellClass: 'font-mono font-semibold tabular-nums justify-end text-right',
        valueFormatter: (p) =>
          p.data ? formatMoneyEu(p.data.amount, { showSign: 'always', showCurrency: false }) : '',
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
  return activePill.value !== 'all' || tagsStore.hasTagFilter;
}

function doesExternalFilterPass(node: { data?: LedgerRow }): boolean {
  const row = node.data;
  if (!row) return true;

  if (tagsStore.hasTagFilter && !tagsStore.matchesFilter(row.fingerprint)) {
    return false;
  }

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
    case 'pdf':
      return tagsStore.hasPdfLink(row.fingerprint);
    default:
      return true;
  }
}

const activeTagFilterCount = computed(() => {
  if (tagsStore.filterSpecial !== 'none') return 1;
  return tagsStore.activeFilterTagIds.length;
});

const hasActiveFilters = computed(
  () =>
    quickFilterText.value.trim().length > 0 ||
    activePill.value !== 'all' ||
    props.activeYear !== null ||
    tagsStore.hasTagFilter ||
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

function syncFilteredCount(): void {
  const api = gridApi.value;
  if (!api || api.isDestroyed()) {
    filteredCount.value = statementFingerprints.value.length;
    return;
  }
  let count = 0;
  api.forEachNodeAfterFilter((node) => {
    if (!node.group && node.data) {
      count += 1;
    }
  });
  if (filteredCount.value !== count) {
    filteredCount.value = count;
  }
}

function syncSelectedRows(): void {
  const api = gridApi.value;
  if (!api || api.isDestroyed()) {
    selectedFingerprints.value = [];
    return;
  }
  const fps: string[] = [];
  for (const node of api.getSelectedNodes()) {
    if (!node.group && node.data) {
      fps.push(node.data.fingerprint);
    }
  }
  selectedFingerprints.value = fps;
}

function onGridReady(params: GridReadyEvent<LedgerRow>): void {
  gridApi.value = params.api;
  syncYearFilterToGrid();
  syncFilteredCount();
  syncSelectedRows();
}

function onFilterChanged(): void {
  const api = gridApi.value;
  if (!api) return;
  const model = api.getFilterModel() ?? {};
  const otherKeys = Object.keys(model).filter((k) => k !== 'bookingYear');
  hasExternalOrColFilters.value = otherKeys.length > 0 || Boolean(api.getAdvancedFilterModel());
  syncFilteredCount();
}

function onFilterOpened(event: FilterOpenedEvent<LedgerRow>): void {
  if ('getColId' in event.column && event.column.getColId() === 'tags') {
    void event.api.getColumnFilterInstance('tags').then((filterInstance) => {
      const setFilter = filterInstance as { refreshFilterValues?: () => void } | null;
      setFilter?.refreshFilterValues?.();
    });
  }
}

function onModelUpdated(): void {
  syncFilteredCount();
}

function onSelectionChanged(): void {
  syncSelectedRows();
}

function selectAllFilteredRows(): void {
  gridApi.value?.selectAll('filtered');
}

function clearRowSelection(): void {
  gridApi.value?.deselectAll();
}

function onRowClicked(event: RowClickedEvent<LedgerRow>): void {
  if (event.node.group || event.node.footer || event.node.rowPinned || !event.data) {
    return;
  }
  const target = event.event?.target as HTMLElement | null;
  if (
    target?.closest('.ag-selection-checkbox') ||
    target?.closest('[data-tag-action]') ||
    target?.closest('[data-pdf-action]')
  ) {
    return;
  }
  emit('selectEntry', event.data.id);
}

function onRowDoubleClicked(event: RowDoubleClickedEvent<LedgerRow>): void {
  if (event.node.group || event.node.footer || event.node.rowPinned || !event.data) {
    return;
  }
  const target = event.event?.target as HTMLElement | null;
  if (
    target?.closest('.ag-selection-checkbox') ||
    target?.closest('[data-tag-action]') ||
    target?.closest('[data-pdf-action]')
  ) {
    return;
  }
  if (tagsStore.hasPdfLink(event.data.fingerprint)) {
    emit('openPdf', event.data.id);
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
    tags: ['tags'],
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
  tagsStore.clearTagFilter();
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
  if (!gridApi.value) return;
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
    const isRowInMultiSelect =
      selectedFingerprints.value.length > 1 && selectedFingerprints.value.includes(row.fingerprint);
    const targetFps = isRowInMultiSelect ? selectedFingerprints.value : [row.fingerprint];
    const targetLabel = isRowInMultiSelect ? `${targetFps.length} selected` : 'record';

    custom.push({
      name: 'Inspect Transaction',
      action: () => emit('selectEntry', row.id),
    });

    if (tagsStore.hasPdfLink(row.fingerprint)) {
      custom.push({
        name: 'View Linked PDF',
        action: () => emit('openPdf', row.id),
      });
      custom.push({
        name: 'Edit / Remove PDF Link…',
        action: () => emit('editPdf', row.id),
      });
    } else {
      custom.push({
        name: 'Attach External PDF Link…',
        action: () => emit('editPdf', row.id),
      });
    }

    custom.push({
      name: isRowInMultiSelect ? `Edit tags (${targetFps.length} selected)…` : 'Edit tags… (T)',
      action: () => {
        if (isRowInMultiSelect) {
          openTagPalette('selected');
        } else {
          openTagPaletteForRow(row.id, row.fingerprint);
        }
      },
    });

    if (tagsStore.tagList.length > 0) {
      const tri = tagsStore.computeTriState(targetFps);
      const addable = tagsStore.tagList.filter((t) => tri[t.id]?.state !== 'all');
      const removable = tagsStore.tagList.filter((t) => (tri[t.id]?.count ?? 0) > 0);

      if (addable.length > 0) {
        custom.push({
          name: `Add tag to ${targetLabel}`,
          subMenu: addable.map((tag) => ({
            name: tag.name,
            action: () => tagsStore.addTagsToEntries(targetFps, [tag.id]),
          })),
        });
      }

      if (removable.length > 0) {
        custom.push({
          name: `Remove tag from ${targetLabel}`,
          subMenu: removable.map((tag) => ({
            name: tag.name,
            action: () => tagsStore.removeTagsFromEntries(targetFps, [tag.id]),
          })),
        });
      }
    }

    custom.push('separator');

    if (row.counterpartyIban) {
      custom.push({
        name: 'Copy Counterparty IBAN',
        action: () => copyText(normalizeIban(row.counterpartyIban)),
      });
    }

    if (row.endToEndId) {
      custom.push({
        name: 'Copy End-to-End ID',
        action: () => copyText(row.endToEndId),
      });
    }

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

  if (tagPaletteOpen.value) return;

  if (event.key === '/' && !isInput && !event.ctrlKey && !event.metaKey && !event.altKey) {
    event.preventDefault();
    toolbarRef.value?.focusQuickFilter();
    return;
  }

  if (
    !isInput &&
    !event.ctrlKey &&
    !event.metaKey &&
    !event.altKey &&
    event.key.toLowerCase() === 't'
  ) {
    event.preventDefault();
    if (event.shiftKey) {
      tagRailOpen.value = true;
      nextTick(() => tagRailRef.value?.focusFilter());
      return;
    }
    if (selectedFingerprints.value.length > 0) {
      openTagPalette('selected');
    } else if (resolveCurrentFocusedRow()) {
      openTagPalette('focused');
    } else {
      openTagPalette('filtered');
    }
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
    selectedFingerprints.value = [];
    nextTick(() => {
      syncYearFilterToGrid();
      syncFilteredCount();
    });
  },
);

watch(
  () => props.selectedEntryId,
  (nextId, prevId) => {
    const api = gridApi.value;
    if (!api || api.isDestroyed()) return;
    const nodes = [];
    if (prevId) {
      const prevNode = api.getRowNode(prevId);
      if (prevNode) nodes.push(prevNode);
    }
    if (nextId) {
      const nextNode = api.getRowNode(nextId);
      if (nextNode) nodes.push(nextNode);
    }
    if (nodes.length > 0) {
      api.redrawRows({ rowNodes: nodes });
    }
  },
);

watch(
  () => tagsStore.assignmentsVersion,
  () => {
    const api = gridApi.value;
    if (!api || api.isDestroyed()) return;
    const filterModel = api.getFilterModel() ?? {};
    const hasTagsColumnFilter = 'tags' in filterModel;
    const isGroupedByTags = api.getRowGroupColumns().some((c) => c.getColId() === 'tags');

    // TagsCellRenderer updates reactively via Pinia with zero cell teardown.
    // Only touch AG Grid filter/grouping pipelines when a tag filter or tag grouping is active.
    if (hasTagsColumnFilter) {
      void api.getColumnFilterInstance('tags').then((filterInstance) => {
        const setFilter = filterInstance as { refreshFilterValues?: () => void } | null;
        setFilter?.refreshFilterValues?.();
      });
    }
    if (tagsStore.hasTagFilter || hasTagsColumnFilter) {
      api.onFilterChanged();
    } else if (isGroupedByTags) {
      api.refreshClientSideRowModel('group');
    }
  },
);

watch(
  () => tagsStore.pdfLinksVersion,
  () => {
    const api = gridApi.value;
    if (!api || api.isDestroyed()) return;
    const changed = tagsStore.lastPdfChangedFingerprints;
    if (changed && changed.length > 0 && changed.length <= 20) {
      const changedSet = new Set(changed);
      const nodesToRedraw = [];
      for (const row of rowData.value) {
        if (changedSet.has(row.fingerprint)) {
          const node = api.getRowNode(row.id);
          if (node) nodesToRedraw.push(node);
        }
      }
      if (nodesToRedraw.length > 0) {
        api.redrawRows({ rowNodes: nodesToRedraw });
      }
    } else {
      api.redrawRows();
    }
    if (activePill.value === 'pdf') {
      api.onFilterChanged();
    }
  },
);

watch(
  [() => tagsStore.filterMode, () => tagsStore.filterSpecial, () => tagsStore.activeFilterTagIds],
  () => {
    gridApi.value?.onFilterChanged();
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
      :tag-rail-open="tagRailOpen"
      :active-tag-filter-count="activeTagFilterCount"
      :filtered-count="filteredCount"
      @update:quick-filter="quickFilterText = $event"
      @update:find-text="findText = $event"
      @select-pill="handleSelectPill"
      @select-group-preset="handleGroupPreset"
      @expand-all-groups="gridApi?.expandAll()"
      @collapse-all-groups="gridApi?.collapseAll()"
      @toggle-tag-rail="tagRailOpen = !tagRailOpen"
      @open-tag-filtered="
        openTagPalette(
          hasActiveFilters
            ? 'filtered'
            : selectedFingerprints.length > 0
              ? 'selected'
              : resolveCurrentFocusedRow()
                ? 'focused'
                : 'filtered',
        )
      "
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
    <div v-if="chartDockOpen" class="relative border-b border-border bg-surface-subtle/30 p-3">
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

    <!-- Main Split: Left Tag Rail + AG Grid Enterprise Ledger -->
    <div class="flex min-h-0 flex-1 overflow-hidden">
      <TagRail
        v-if="tagRailOpen"
        ref="tagRailRef"
        :statement-fingerprints="statementFingerprints"
        :selected-fingerprints="selectedFingerprints"
        @collapse="tagRailOpen = false"
        @export-xml="emit('exportXml')"
      />

      <div class="camt-ledger-host relative min-h-[380px] min-w-0 flex-1">
        <AgGridVue
          class="h-full w-full"
          :theme="camtGridTheme"
          :row-data="gridRowData"
          :column-defs="columnDefs"
          :default-col-def="defaultColDef"
          :auto-group-column-def="autoGroupColumnDef"
          :get-row-id="getRowId"
          :get-row-class="getRowClass"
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
          :row-selection="rowSelection"
          :status-bar="statusBar"
          :enable-charts="true"
          :chart-themes="chartThemes"
          :popup-parent="popupParent"
          :get-context-menu-items="getContextMenuItems"
          :animate-rows="false"
          @grid-ready="onGridReady"
          @filter-changed="onFilterChanged"
          @filter-opened="onFilterOpened"
          @model-updated="onModelUpdated"
          @selection-changed="onSelectionChanged"
          @row-clicked="onRowClicked"
          @row-double-clicked="onRowDoubleClicked"
          @cell-key-down="onCellKeyDown"
          @find-changed="onFindChanged"
        />

        <FloatingBulkBar
          :selected-fingerprints="selectedFingerprints"
          :filtered-count="filteredCount"
          @open-palette="openTagPalette"
          @select-all-filtered="selectAllFilteredRows"
          @clear-selection="clearRowSelection"
        />
      </div>
    </div>

    <TagCommandPalette
      :open="tagPaletteOpen"
      :initial-scope="tagPaletteScope"
      :focused-fingerprint="paletteFocusedFingerprint"
      :focused-label="paletteFocusedLabel"
      :selected-fingerprints="selectedFingerprints"
      :filtered-fingerprints="paletteFilteredFingerprints"
      @close="tagPaletteOpen = false"
    />

    <TagUndoToast />
  </section>
</template>

<style scoped>
.camt-ledger-host :deep(.ag-row.camt-row-pdf-linked) {
  background-color: var(--row-pdf-bg) !important;
  box-shadow: inset 3px 0 0 0 var(--row-pdf-accent);
}

.camt-ledger-host :deep(.ag-row.camt-row-pdf-linked.ag-row-hover) {
  background-color: var(--row-pdf-bg-hover) !important;
}

.camt-ledger-host :deep(.camt-row-inspected) {
  box-shadow: inset 3px 0 0 0 var(--accent-base);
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
