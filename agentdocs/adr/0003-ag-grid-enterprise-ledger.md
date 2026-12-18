# ADR-0003: Use AG Grid Enterprise & Integrated Charts (`ag-grid-vue3`, `ag-grid-enterprise`, `ag-charts-enterprise`)

- **Status:** Accepted
- **Date:** 2026-12-18
- **Owners:** User + Planning Agent

## Context

The core surface of the CAMT.053 Statement Viewer is a high-density financial transaction ledger that must handle large bank statements, expandable batch bookings (`<Btch>` + `<TxDtls>`), multi-dimensional filtering, grouping/subtotals, range selection summaries, column customization, local Excel/CSV export, and interactive cashflow/category charts.

ADR-0002 initially added `@tanstack/vue-virtual` for a custom Tailwind table. The user has chosen **AG Grid Enterprise** (professional variant) with **AllEnterpriseModule** and **AG Charts Enterprise** Integrated Charts.

## Decision

1. **Install `ag-grid-vue3` (`37.x`), `ag-grid-enterprise` (`37.x`, identical version), and `ag-charts-enterprise` (`15.x`)**, and remove `@tanstack/vue-virtual` when installing AG Grid.
2. **Register `AllEnterpriseModule.with(AgChartsEnterpriseModule)`** in `src/lib/agGrid.ts` via `ModuleRegistry.registerModules([...])` (with `enableDevValidations()` in development) so every AG Grid Enterprise plugin and Integrated Charts / Sparklines capability is immediately available without incremental module wiring:
   - **Master / Detail** (`masterDetail`, `isRowMaster`, `detailCellRendererParams`) for expanding `<Btch>` entries into `<TxDtls>` child grids
   - **Integrated Charts** (`enableCharts`, `chartDataType`, `popupParent`) for ad-hoc range charts and preset cashflow/category visualizations
   - **Immediate Search & Filtering:** Floating Filters (`floatingFilter: true`), cached Quick Filter (`cacheQuickFilter` + `includeHiddenColumnsInQuickFilter`), in-grid Find (`findSearchValue`), Set Filter (with `Year → Month → Day` date tree list), Multi Filter, and toggleable **Advanced Filter** expression bar/builder (`enableAdvancedFilter`)
   - **Side Bar** (`columns` & `filters` tool panels) for toggling optional ISO 20022 fields and `bookingYear`/`bookingMonth` dimensions
   - **Row Grouping & Totals:** Drag-and-drop Row Group Panel (`rowGroupPanelShow`), one-click grouping presets (`Month`, `Year → Month`, `Counterparty`, `Category`), and `groupTotalRow` / `grandTotalRow` powered by custom exact-decimal `aggFuncs`
   - **Cell Selection & Status Bar** for live selection counts and exact-decimal sums
   - **Excel (`.xlsx`) & CSV Export, Context Menu, Column Menu & Clipboard**
3. **Theming & dark mode:** Use AG Grid's v33+ **Theming API** (`themeQuartz.withParams(..., 'light').withParams(..., 'dark')`) mapped directly to `DESIGN.md` semantic tokens, switched via `data-ag-theme-mode` synchronized with `.dark` on `<html>`. Do not use legacy CSS themes.
4. **Exact money math in AG Grid:** Supply a custom aggregation function (`aggFuncs`) using `src/domain/camt053/money.ts` (`bigint` scaled arithmetic) for row-group totals and custom status bar components so AG Grid never accumulates IEEE-754 floating-point drift.
5. **License key hygiene:** Load optional license key via `import.meta.env.VITE_AG_GRID_LICENSE_KEY` (`LicenseManager.setLicenseKey(...)` when non-empty). Document in `.env.example`; never commit real keys (`.env.local` is gitignored). During local development without a key, AG Grid Enterprise runs in trial/evaluation mode.

## Alternatives Considered

| Option                                          | Pros                           | Cons                                                                            | Why Rejected                                                                         |
| ----------------------------------------------- | ------------------------------ | ------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| Custom Tailwind table + `@tanstack/vue-virtual` | Tiny bundle, zero license cost | High effort to build grouping, set filters, Excel export, charts, Master/Detail | User chose AG Grid Enterprise for rich plugins                                       |
| Selective AG Grid module registration           | Smaller production bundle      | Friction adding plugins iteratively during buildout                             | User chose `AllEnterpriseModule` so all Enterprise plugins are available immediately |

## Consequences

- **Positive:** Full suite of enterprise financial grid plugins (Master/Detail, Integrated Charts, Excel export, grouping, set filters, status bar, context menu) available from Phase 0.
- **Negative / Tradeoffs:** Larger client bundle from `AllEnterpriseModule` + `AgChartsEnterpriseModule` (mitigated via Vite vendor chunking); commercial license required for watermark-free production deployment.
- **Invariants:**
  - `ag-grid-vue3` and `ag-grid-enterprise` must always remain on identical versions.
  - `src/domain/camt053/` remains 100% AG Grid–free; grid adapters and `ColDef` definitions live strictly under `src/features/ledger/`.
  - Custom cell renderers must interpolate untrusted XML strings safely via Vue templates/text nodes (never `innerHTML`).
