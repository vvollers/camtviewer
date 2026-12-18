import type { ColDef, ISetFilterParams, ValueFormatterParams } from 'ag-grid-enterprise';
import { compareMoney, formatMoneyEu } from '@/domain/camt053';
import { formatIban, redactIban } from '@/utils/iban';
import AmountCellRenderer from './cells/AmountCellRenderer.vue';
import CategoryCellRenderer from './cells/CategoryCellRenderer.vue';
import CounterpartyCellRenderer from './cells/CounterpartyCellRenderer.vue';
import RemittanceCellRenderer from './cells/RemittanceCellRenderer.vue';
import StatusCellRenderer from './cells/StatusCellRenderer.vue';
import { isExactAggResult } from './exactAgg';
import type { LedgerGridContext, LedgerRow } from './types';

function formatExportAmount(params: ValueFormatterParams<LedgerRow>): string {
  const ctx = params.context as LedgerGridContext | undefined;
  if (ctx?.privacyMode) return '••••,••';
  if (isExactAggResult(params.value)) {
    return formatMoneyEu(params.value.money, {
      showSign: 'always',
      minusSign: 'ascii',
      showCurrency: false,
    });
  }
  if (params.data) {
    return formatMoneyEu(params.data.amount, {
      showSign: 'always',
      minusSign: 'ascii',
      showCurrency: false,
    });
  }
  return '';
}

function formatUnsignedExport(params: ValueFormatterParams<LedgerRow>): string {
  const ctx = params.context as LedgerGridContext | undefined;
  if (ctx?.privacyMode) return '••••,••';
  if (isExactAggResult(params.value)) {
    return formatMoneyEu(params.value.money, {
      showSign: 'never',
      showCurrency: false,
    });
  }
  if (typeof params.value === 'number' && params.value === 0) {
    return '';
  }
  return params.value != null ? String(params.value) : '';
}

function formatPrivacyIban(params: ValueFormatterParams<LedgerRow>): string {
  const raw = typeof params.value === 'string' ? params.value : '';
  if (!raw) return '';
  const ctx = params.context as LedgerGridContext | undefined;
  return ctx?.privacyMode ? redactIban(raw) : formatIban(raw);
}

function formatPrivacyText(params: ValueFormatterParams<LedgerRow>): string {
  const raw = typeof params.value === 'string' ? params.value : '';
  if (!raw) return '';
  const ctx = params.context as LedgerGridContext | undefined;
  return ctx?.privacyMode ? '••••••' : raw;
}

export function buildLedgerColumnDefs(currency: string): ColDef<LedgerRow>[] {
  return [
    {
      colId: 'bookingDate',
      field: 'bookingDate',
      headerName: 'Date',
      width: 124,
      minWidth: 112,
      sort: 'desc',
      enableRowGroup: true,
      chartDataType: 'category',
      cellClass: 'font-mono text-[13px] tabular-nums text-ink-secondary',
      filter: 'agSetColumnFilter',
      filterValueGetter: (params) => params.data?.bookingDateObj ?? null,
      filterParams: {
        treeList: true,
        comparator: (a: Date | null, b: Date | null) => {
          if (!a && !b) return 0;
          if (!a) return 1;
          if (!b) return -1;
          return b.getTime() - a.getTime();
        },
      } as ISetFilterParams<LedgerRow, Date>,
    },
    {
      colId: 'counterpartyName',
      field: 'counterpartyName',
      headerName: 'Counterparty',
      minWidth: 210,
      flex: 1.15,
      enableRowGroup: true,
      chartDataType: 'category',
      cellRenderer: 'agGroupCellRenderer',
      cellRendererParams: {
        innerRenderer: CounterpartyCellRenderer,
        suppressCount: true,
      },
      filter: 'agMultiColumnFilter',
      valueFormatter: formatPrivacyText,
    },
    {
      colId: 'primaryRemittance',
      field: 'primaryRemittance',
      headerName: 'Remittance / Description',
      minWidth: 240,
      flex: 1.65,
      cellRenderer: RemittanceCellRenderer,
      filter: 'agTextColumnFilter',
      valueFormatter: formatPrivacyText,
    },
    {
      colId: 'categoryLabel',
      field: 'categoryLabel',
      headerName: 'Category',
      width: 195,
      minWidth: 165,
      enableRowGroup: true,
      chartDataType: 'category',
      cellRenderer: CategoryCellRenderer,
      filter: 'agMultiColumnFilter',
    },
    {
      colId: 'status',
      field: 'status',
      headerName: 'Status',
      width: 145,
      minWidth: 125,
      enableRowGroup: true,
      cellRenderer: StatusCellRenderer,
      filter: 'agSetColumnFilter',
    },
    {
      colId: 'signedNumber',
      field: 'signedNumber',
      headerName: `Amount (${currency})`,
      width: 150,
      minWidth: 132,
      type: 'rightAligned',
      headerClass: 'ag-right-aligned-header',
      cellRenderer: AmountCellRenderer,
      filter: 'agNumberColumnFilter',
      aggFunc: 'exactSum',
      chartDataType: 'series',
      valueFormatter: formatExportAmount,
      comparator: (valA, valB, nodeA, nodeB) => {
        if (isExactAggResult(valA) && isExactAggResult(valB)) {
          if (valA.money.currency === valB.money.currency) {
            return compareMoney(valA.money, valB.money);
          }
          return valA.numericValue - valB.numericValue;
        }
        const mA = nodeA?.data?.amount;
        const mB = nodeB?.data?.amount;
        if (mA && mB && mA.currency === mB.currency) {
          return compareMoney(mA, mB);
        }
        return Number(valA ?? 0) - Number(valB ?? 0);
      },
    },
    // Optional / Groupable / Searchable Hidden Columns (toggleable via Side Bar)
    {
      colId: 'bookingYear',
      field: 'bookingYear',
      headerName: 'Year',
      width: 90,
      hide: true,
      enableRowGroup: true,
      chartDataType: 'category',
      filter: 'agSetColumnFilter',
      cellClass: 'font-mono tabular-nums',
    },
    {
      colId: 'bookingMonth',
      field: 'bookingMonth',
      headerName: 'Month',
      width: 105,
      hide: true,
      enableRowGroup: true,
      chartDataType: 'category',
      filter: 'agSetColumnFilter',
      cellClass: 'font-mono tabular-nums',
    },
    {
      colId: 'direction',
      field: 'direction',
      headerName: 'Direction',
      width: 105,
      hide: true,
      enableRowGroup: true,
      chartDataType: 'category',
      filter: 'agSetColumnFilter',
    },
    {
      colId: 'valueDate',
      field: 'valueDate',
      headerName: 'Value Date',
      width: 118,
      hide: true,
      cellClass: 'font-mono tabular-nums',
      filter: 'agTextColumnFilter',
    },
    {
      colId: 'creditNumber',
      field: 'creditNumber',
      headerName: `Credit (${currency})`,
      width: 130,
      hide: true,
      type: 'rightAligned',
      aggFunc: 'exactSum',
      chartDataType: 'series',
      filter: 'agNumberColumnFilter',
      valueFormatter: formatUnsignedExport,
      cellClass: 'font-mono tabular-nums text-credit',
    },
    {
      colId: 'debitNumber',
      field: 'debitNumber',
      headerName: `Debit (${currency})`,
      width: 130,
      hide: true,
      type: 'rightAligned',
      aggFunc: 'exactSum',
      chartDataType: 'series',
      filter: 'agNumberColumnFilter',
      valueFormatter: formatUnsignedExport,
      cellClass: 'font-mono tabular-nums',
    },
    {
      colId: 'counterpartyIban',
      field: 'counterpartyIban',
      headerName: 'Counterparty IBAN',
      width: 210,
      hide: true,
      cellClass: 'font-mono text-xs',
      filter: 'agTextColumnFilter',
      valueFormatter: formatPrivacyIban,
    },
    {
      colId: 'counterpartyBic',
      field: 'counterpartyBic',
      headerName: 'Counterparty BIC',
      width: 130,
      hide: true,
      cellClass: 'font-mono text-xs',
      filter: 'agTextColumnFilter',
    },
    {
      colId: 'structuredRef',
      field: 'structuredRef',
      headerName: 'Structured Ref',
      width: 170,
      hide: true,
      cellClass: 'font-mono text-xs',
      filter: 'agTextColumnFilter',
      valueFormatter: formatPrivacyText,
    },
    {
      colId: 'endToEndId',
      field: 'endToEndId',
      headerName: 'End-to-End ID',
      width: 175,
      hide: true,
      cellClass: 'font-mono text-xs',
      filter: 'agTextColumnFilter',
      valueFormatter: formatPrivacyText,
    },
    {
      colId: 'uetr',
      field: 'uetr',
      headerName: 'UETR',
      width: 260,
      hide: true,
      cellClass: 'font-mono text-xs',
      filter: 'agTextColumnFilter',
      valueFormatter: formatPrivacyText,
    },
    {
      colId: 'mandateId',
      field: 'mandateId',
      headerName: 'Mandate ID',
      width: 150,
      hide: true,
      cellClass: 'font-mono text-xs',
      filter: 'agTextColumnFilter',
      valueFormatter: formatPrivacyText,
    },
    {
      colId: 'entryRef',
      field: 'entryRef',
      headerName: 'Entry Ref',
      width: 145,
      hide: true,
      cellClass: 'font-mono text-xs',
      filter: 'agTextColumnFilter',
    },
    {
      colId: 'acctSvcrRef',
      field: 'acctSvcrRef',
      headerName: 'Bank Ref',
      width: 175,
      hide: true,
      cellClass: 'font-mono text-xs',
      filter: 'agTextColumnFilter',
    },
    {
      colId: 'bkTxCdIso',
      field: 'bkTxCdIso',
      headerName: 'ISO BkTxCd',
      width: 140,
      hide: true,
      cellClass: 'font-mono text-xs',
      filter: 'agSetColumnFilter',
    },
    {
      colId: 'currency',
      field: 'currency',
      headerName: 'Currency',
      width: 90,
      hide: true,
      cellClass: 'font-mono text-xs',
      filter: 'agSetColumnFilter',
    },
    {
      colId: 'fullRemittance',
      field: 'fullRemittance',
      headerName: 'Full Remittance',
      width: 260,
      hide: true,
      filter: 'agTextColumnFilter',
      valueFormatter: formatPrivacyText,
    },
  ];
}
