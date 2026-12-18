import { AgChartsEnterpriseModule } from 'ag-charts-enterprise';
import {
  AllEnterpriseModule,
  enableDevValidations,
  LicenseManager,
  ModuleRegistry,
  themeQuartz,
} from 'ag-grid-enterprise';

let initialized = false;

/**
 * Registers AG Grid Enterprise + AG Charts Enterprise once and applies optional
 * license key from Vite env (`VITE_AG_GRID_LICENSE_KEY`).
 */
export function initAgGrid(): void {
  if (initialized) {
    return;
  }
  initialized = true;

  if (import.meta.env.DEV) {
    enableDevValidations();
  }

  ModuleRegistry.registerModules([AllEnterpriseModule.with(AgChartsEnterpriseModule)]);

  const licenseKey = import.meta.env.VITE_AG_GRID_LICENSE_KEY?.trim();
  if (licenseKey) {
    LicenseManager.setLicenseKey(licenseKey);
  }
}

/**
 * Nordic Ledger AG Grid theme synced to DESIGN.md semantic tokens.
 * Switched dynamically via `document.documentElement.dataset.agThemeMode` (`light` | `dark`).
 */
export const camtGridTheme = themeQuartz
  .withParams(
    {
      browserColorScheme: 'light',
      backgroundColor: '#ffffff',
      foregroundColor: '#0f172a',
      subtleTextColor: '#475569',
      accentColor: '#1d4ed8',
      chromeBackgroundColor: '#f1f5f9',
      headerBackgroundColor: '#f8fafc',
      headerTextColor: '#475569',
      headerFontSize: 12,
      headerFontWeight: 600,
      headerHeight: 38,
      headerColumnBorder: false,
      headerRowBorder: true,
      borderColor: '#e2e6ec',
      wrapperBorder: false,
      wrapperBorderRadius: 0,
      rowBorder: { style: 'solid', width: 1, color: '#e2e6ec' },
      rowHoverColor: '#f8fafc',
      selectedRowBackgroundColor: '#eff6ff',
      rangeSelectionBorderColor: '#1d4ed8',
      rangeSelectionBackgroundColor: 'rgba(29, 78, 216, 0.10)',
      oddRowBackgroundColor: '#ffffff',
      pinnedRowBackgroundColor: '#f8fafc',
      rowHeight: 42,
      fontSize: 13,
      fontFamily:
        "ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
      cellHorizontalPaddingScale: 0.9,
      spacing: 6,
      inputBackgroundColor: '#ffffff',
      inputBorder: { style: 'solid', width: 1, color: '#cbd5e1' },
      inputFocusBorder: { style: 'solid', width: 1, color: '#1d4ed8' },
      sideBarBackgroundColor: '#f8fafc',
    },
    'light',
  )
  .withParams(
    {
      browserColorScheme: 'dark',
      backgroundColor: '#0f1520',
      foregroundColor: '#f1f5f9',
      subtleTextColor: '#94a3b8',
      accentColor: '#38bdf8',
      chromeBackgroundColor: '#131b2a',
      headerBackgroundColor: '#131b2a',
      headerTextColor: '#94a3b8',
      headerFontSize: 12,
      headerFontWeight: 600,
      headerHeight: 38,
      headerColumnBorder: false,
      headerRowBorder: true,
      borderColor: '#1e293b',
      wrapperBorder: false,
      wrapperBorderRadius: 0,
      rowBorder: { style: 'solid', width: 1, color: '#1e293b' },
      rowHoverColor: '#152033',
      selectedRowBackgroundColor: '#162338',
      rangeSelectionBorderColor: '#38bdf8',
      rangeSelectionBackgroundColor: 'rgba(56, 189, 248, 0.14)',
      oddRowBackgroundColor: '#0f1520',
      pinnedRowBackgroundColor: '#131b2a',
      rowHeight: 42,
      fontSize: 13,
      fontFamily:
        "ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
      cellHorizontalPaddingScale: 0.9,
      spacing: 6,
      inputBackgroundColor: '#090d14',
      inputBorder: { style: 'solid', width: 1, color: '#2d3b52' },
      inputFocusBorder: { style: 'solid', width: 1, color: '#38bdf8' },
      sideBarBackgroundColor: '#131b2a',
    },
    'dark',
  );
