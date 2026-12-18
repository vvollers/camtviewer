import type { ChartRef, GridApi } from 'ag-grid-enterprise';
import type { ChartPresetId, LedgerRow } from './types';

export interface ChartPresetDefinition {
  readonly id: ChartPresetId;
  readonly label: string;
  readonly description: string;
}

export const CHART_PRESETS: readonly ChartPresetDefinition[] = [
  {
    id: 'monthly-cashflow',
    label: 'Monthly Cashflow',
    description: 'Credits vs Debits grouped by YYYY-MM',
  },
  {
    id: 'daily-net',
    label: 'Daily Net Cashflow',
    description: 'Net amount per booking date',
  },
  {
    id: 'category-breakdown',
    label: 'Credits vs Debits by Category',
    description: 'ISO BkTxCd category comparison',
  },
  {
    id: 'top-counterparties',
    label: 'Counterparty Breakdown',
    description: 'Net cashflow by counterparty',
  },
];

export function openChartPreset(
  api: GridApi<LedgerRow>,
  presetId: ChartPresetId,
  chartContainer: HTMLElement,
  currency: string,
): ChartRef | undefined {
  const rowCount = api.getDisplayedRowCount();
  if (rowCount === 0) return undefined;

  const rowEndIndex = Math.max(0, rowCount - 1);

  if (presetId === 'monthly-cashflow') {
    return api.createRangeChart({
      chartContainer,
      chartType: 'groupedColumn',
      cellRange: {
        rowStartIndex: 0,
        rowEndIndex,
        columns: ['bookingMonth', 'creditNumber', 'debitNumber'],
      },
      aggFunc: 'sum',
      chartThemeOverrides: {
        common: {
          title: {
            enabled: true,
            text: `Monthly Credits vs Debits (${currency})`,
          },
        },
      },
    });
  }

  if (presetId === 'daily-net') {
    return api.createRangeChart({
      chartContainer,
      chartType: 'column',
      cellRange: {
        rowStartIndex: 0,
        rowEndIndex,
        columns: ['bookingDate', 'signedNumber'],
      },
      aggFunc: 'sum',
      chartThemeOverrides: {
        common: {
          title: {
            enabled: true,
            text: `Daily Net Cashflow (${currency})`,
          },
        },
      },
    });
  }

  if (presetId === 'category-breakdown') {
    return api.createRangeChart({
      chartContainer,
      chartType: 'groupedBar',
      cellRange: {
        rowStartIndex: 0,
        rowEndIndex,
        columns: ['categoryLabel', 'creditNumber', 'debitNumber'],
      },
      aggFunc: 'sum',
      chartThemeOverrides: {
        common: {
          title: {
            enabled: true,
            text: `Credits vs Debits by Category (${currency})`,
          },
        },
      },
    });
  }

  return api.createRangeChart({
    chartContainer,
    chartType: 'bar',
    cellRange: {
      rowStartIndex: 0,
      rowEndIndex,
      columns: ['counterpartyName', 'signedNumber'],
    },
    aggFunc: 'sum',
    chartThemeOverrides: {
      common: {
        title: {
          enabled: true,
          text: `Net Amount by Counterparty (${currency})`,
        },
      },
    },
  });
}
