# Handover: CAMT.053 Bank Statement Viewer v1 Completion

- **Date:** 2026-12-18
- **Branch / Commit:** `main` (Phases 0–6 implemented and verified)
- **Related Docs:**
  - `agentdocs/plans/2026-12-18-camt053-viewer-initial-plan.md`
  - `agentdocs/adr/0003-ag-grid-enterprise-ledger.md`
  - `agentdocs/adr/0004-parsing-persistence-and-locale-decisions.md`
  - `DESIGN.md`

## Current State

- **Completed (Phases 0–6):**
  - **Phase 0:** Replaced `@tanstack/vue-virtual` with `ag-grid-vue3@37.0.0`, `ag-grid-enterprise@37.0.0`, and `ag-charts-enterprise@15.0.0`; registered `AllEnterpriseModule.with(AgChartsEnterpriseModule)` + Nordic Ledger `themeQuartz` (`light` / `dark`) in `src/lib/agGrid.ts`; synced OS preference & manual toggle to `<html class="dark">` and `data-ag-theme-mode` via `src/composables/useThemeMode.ts`; added `.env.example` and tightened ESLint domain boundary rules.
  - **Phase 1:** Implemented 100% pure TypeScript CAMT.053 domain core in `src/domain/camt053/` (`money.ts`, `types.ts`, `encoding.ts`, `remittanceTags.ts`, `bkTxCd.ts`, `reconcile.ts`, `parser.ts`) + `src/utils/iban.ts` & `src/utils/date.ts`. Supports `camt.053.001.02`–`001.10`, multi-`<Stmt>`, batch `<Btch>`/`<TxDtls>`, reversals, `PDNG`/`INFO`, BOM + `ISO-8859-1`/`windows-1252`/`UTF-8` encoding detection, German DK SEPA & Dutch ABN AMRO tag parsing, exact `bigint` arithmetic with fixed EU `1.234,56` formatting, and booked reconciliation. Added multi-year synthetic fixture (`tests/fixtures/camt053/camt053-v08-multi-year.xml`). Domain branch coverage: **95.57%** (lines: 100%, functions: 100%).
  - **Phase 2:** Implemented zero-dependency IndexedDB wrapper (`src/utils/indexedDb.ts`) and Pinia setup store (`src/stores/statements.ts`) using `shallowRef` for immutable parsed documents, memory-only by default (zero IndexedDB writes until opted in), and atomic wipe on toggle-off or **Clear Session**.
  - **Phase 3:** Built domain-agnostic Tailwind v4 primitives (`src/components/ui/`), drag-and-drop empty state & error/warning banners (`src/features/upload/`), and Nordic Ledger `WorkspaceHeader.vue` + hairline `ReconciliationRibbon.vue` (`src/features/statement/`).
  - **Phase 4:** Built AG Grid Enterprise ledger (`src/features/ledger/`) with immutable row adapter, custom `bigint` `exactSum` aggregation + `ExactRangeStatusPanel.vue`, XSS-safe Vue cell renderers, Master/Detail batch grids, `YearSwitcher.vue` (`Alt+←`/`Alt+→`), cached Quick Filter (`/`) across visible + hidden ISO columns, in-grid Find (`Ctrl+F`), Floating/Multi/Set(`treeList`)/Advanced filters, Row Grouping presets (`Flat`/`Month`/`Year → Month`/`Counterparty`/`Category`/`Direction`), Side Bar, Integrated Charts presets, Context Menu, and Excel/CSV export.
  - **Phase 5:** Built docked desktop / mobile drawer `EntryInspector.vue` (`Details`, `ISO Refs`, `Raw XML` tabs) and XSS-safe `RawXmlViewer.vue` (pure Vue text interpolation, zero `v-html`), composed in `src/App.vue`.
  - **Phase 6:** Wired reactive **Privacy / Redact Mode** across header, reconciliation ribbon, AG Grid cells, Master/Detail, status bar, charts dock, and Raw XML viewer; added Vite vendor chunking (`vendor-ag-grid`, `vendor-ag-charts`, `vendor-vue`); added Playwright E2E + `@axe-core/playwright` WCAG AA suite covering light & dark modes and visually verified both rendered modes against `agentdocs/research/mockups/nordic-ledger.png`.
- **Remaining:** None for v1 scope.

## Key Decisions & Discoveries

- **AG Grid Enterprise v37 + pnpm strict resolution:** Import community symbols (`enableDevValidations`, `ModuleRegistry`, `themeQuartz`, types) directly from `'ag-grid-enterprise'` rather than `'ag-grid-community'` so pnpm strict `node_modules` resolves cleanly.
- **AG Grid Warning #213:** Dynamically omit the Side Bar `filters` tool panel while `enableAdvancedFilter` is enabled so AG Grid logs zero warnings.
- **IndexedDB persistence race fix:** `setPersistLocally(true)` awaits `activeStorage.saveMany(...)` before flipping the UI badge to `Local-only · IndexedDB` so an immediate reload cannot abort an in-flight write.
- **WCAG AA fixes caught by `@axe-core/playwright`:** Placed `UiCopyButton` inside `<dd>` (not as a sibling inside `<dl> > <div>`) and replaced `aria-label` on the statement switcher button with `<span class="sr-only">` so the accessible name always contains visible button text.
- **License key:** Copy `.env.example` to `.env.local` and set `VITE_AG_GRID_LICENSE_KEY` for watermark-free production deployments.

## Verification Status

| Check            | Command              | Result                                                                |
| ---------------- | -------------------- | --------------------------------------------------------------------- |
| Peer deps        | `pnpm peers check`   | Pass (0 issues; `ag-grid-vue3` === `ag-grid-enterprise` === 37.0.0)   |
| Static checks    | `pnpm check`         | Pass (`vue-tsc`, `tsc`, ESLint boundary rules, Prettier)              |
| Unit & coverage  | `pnpm test:coverage` | Pass (12 files, 46 tests; `src/domain/camt053` 95.57% branch cov)     |
| Production build | `pnpm build`         | Pass (Vite 8 build with `vendor-ag-grid` & `vendor-ag-charts` chunks) |
| E2E & WCAG AA    | `pnpm test:e2e`      | Pass (4/4 Playwright Chromium tests, 0 axe-core WCAG AA violations)   |

## Next Concrete Actions

1. Optional for production deployment: add `VITE_AG_GRID_LICENSE_KEY` in `.env.local` (never commit keys) and deploy `dist/` as a static client-only bundle.
2. Future v2 enhancements (if requested): merged multi-file/multi-account ledger view or Web Worker streaming parser for 50 MB+ corporate statements.
