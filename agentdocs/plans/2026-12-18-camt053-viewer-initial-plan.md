# Plan: CAMT.053 Bank Statement Viewer / Browser (v1 Roadmap)

- **Status:** Approved (decisions locked; ready for Phase 0)
- **Date:** 2026-12-18
- **Related ADRs:**
  - `agentdocs/adr/0001-initial-stack-and-privacy-architecture.md`
  - `agentdocs/adr/0002-ui-utilities-and-verification-tooling.md`
  - `agentdocs/adr/0003-ag-grid-enterprise-ledger.md`
  - `agentdocs/adr/0004-parsing-persistence-and-locale-decisions.md`

## 1. Goal & Scope

Build a fast, privacy-first, client-only **Vue 3 + TypeScript** web application for loading, inspecting, reconciling, filtering, grouping, charting, and exporting ISO 20022 **CAMT.053** (`camt.053.001.02` through `camt.053.001.10`) bank statement XML files — powered by **AG Grid Enterprise** (`AllEnterpriseModule` + `AgChartsEnterpriseModule`).

### Locked Architectural Decisions

| Area              | Decision                                                                                                                                                                                                                   | Reference                                                   |
| ----------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| Table & Charts    | **AG Grid Enterprise v37** (`ag-grid-vue3` + `ag-grid-enterprise`) + **AG Charts Enterprise** (`ag-charts-enterprise`) registered via `AllEnterpriseModule.with(AgChartsEnterpriseModule)`; remove `@tanstack/vue-virtual` | ADR-0003                                                    |
| XML Parsing       | Native browser **`DOMParser`** + **`XMLSerializer`** on main thread (zero extra XML dependency; matches Vitest `jsdom` 1-to-1)                                                                                             | ADR-0004                                                    |
| Statement Scope   | **Single active `<Stmt>`** in the ledger at a time, with a header switcher across all loaded files and statements                                                                                                          | ADR-0004                                                    |
| Storage / Privacy | **Memory-only by default** (`shallowRef` in Pinia) + **explicit opt-in IndexedDB** persistence toggle with one-click full wipe                                                                                             | ADR-0004                                                    |
| Language & Locale | **English UI** with fixed **European number formatting (`1.234,56`)** and **ISO `YYYY-MM-DD`** dates                                                                                                                       | ADR-0004                                                    |
| Visual Direction  | **Nordic Ledger** (Swiss-Dutch crisp financial paper), compact top-bar statement switcher, docked right Inspector, **OS/system** default light/dark + manual toggle                                                        | `DESIGN.md`, `agentdocs/research/mockups/nordic-ledger.png` |

### In Scope (v1)

- Local-only multi-file `.xml` drag-and-drop / file picker + bundled synthetic sample statement loader.
- Accurate parsing of `camt.053.001.02` through `camt.053.001.10`, including multi-`<Stmt>` files, `OPBD`/`PRCD`/`CLBD`/`CLAV` balances, batch bookings (`<Btch>` + `<TxDtls>`), reversals (`RvslInd`), `BOOK`/`PDNG`/`INFO` statuses, structured & unstructured remittance, ISO-8859-1 / windows-1252 / UTF-8 encodings, and non-fatal parser warnings.
- Smart parsing of Dutch/German bank remittance tags (`EREF+`/`MREF+`/`CRED+`/`SVWZ+`/`ABWA+`, ABN AMRO `/TRTP/.../IBAN/.../NAME/.../REMI/...`) surfaced cleanly in the Transaction Inspector alongside raw text.
- Exact `bigint`-scaled decimal money arithmetic (`1.234,56` EU formatting) and automatic booked-balance reconciliation (`opening + net booked === closing`) with transparent mismatch delta reporting.
- **AG Grid Enterprise** ledger with immediate **Floating Filters**, cached **Quick Filter** across visible & hidden ISO columns, **Find** match highlighting (`Ctrl+F`), visual **Advanced Filter** expression bar/builder, **Set/Multi Filters** (with `Year → Month → Day` date tree list), **Side Bar** (Columns & Filters panels), one-click & drag-and-drop **Row Grouping** with `groupTotalRow`/`grandTotalRow` exact-decimal subtotals, **Master/Detail** batch expansion, Cell Selection + Status Bar summaries, Context Menu, **Integrated Charts** (cashflow & category charts), and local **Excel (`.xlsx`) / CSV** export.
- **Fast Year Switcher** segmented bar across loaded statements and multi-year exports (with per-year entry counts and keyboard stepping `Alt+←` / `Alt+→`).
- Slide-over **Transaction Inspector** with full ISO 20022 metadata, parsed SEPA remittance tags, copyable IBAN/references, batch breakdown, and safe **Raw `<Ntry>` XML** snippet viewer.
- Light/dark theme (`DESIGN.md` semantic tokens synced to AG Grid `themeQuartz`), keyboard shortcuts, **Privacy / Redact Mode** toggle, opt-in IndexedDB toggle + full session wipe, and WCAG AA accessibility verified via `@axe-core/playwright`.

### Explicit Non-Goals (v1)

- No backend server, user accounts, cloud upload, or telemetry.
- No editing or re-generating CAMT.053 XML files (viewer/analyzer only).
- No live bank API / PSD2 open-banking integrations.
- No merged cross-file / cross-account ledger mode in v1 (single active `<Stmt>` only).
- No multi-language UI (`vue-i18n`).

## 2. System Architecture & Data Flow

```text
[File Drop / Picker / Sample / Opt-in IndexedDB Restore]
        │  ArrayBuffer (raw bytes)
        ▼
[src/domain/camt053/]  (Pure TS — zero Vue, Pinia, or AG Grid imports)
   ├── encoding.ts        BOM & <?xml encoding="..."?> sniff (UTF-8 / ISO-8859-1 / win-1252)
   ├── parser.ts          Native DOMParser + XMLSerializer (camt.053.001.02–001.10)
   ├── remittanceTags.ts  German DK (EREF+/SVWZ+) & ABN AMRO (/TRTP/.../REMI/...) tag parser
   ├── money.ts           Exact bigint-scaled MoneyAmount & EU 1.234,56 formatter
   ├── reconcile.ts       OPBD/PRCD → CLBD booked reconciliation & TxsSummry check
   └── bkTxCd.ts          ISO 20022 Domain / Family / SubFamily human-readable catalog
        │  Immutable CamtParseResult
        ▼
[src/stores/statements.ts (Pinia)]
   ├── shallowRef documents, activeFileId, activeStatementId, selectedEntryId
   ├── privacyMode (redact toggle), persistLocally (opt-in IndexedDB flag)
   └── src/utils/indexedDb.ts (reads/writes raw file blobs ONLY when opted in; atomic wipe)
        │
        ▼
[Workspace UI (src/features/)]
   ├── upload/     Dropzone empty state, multi-file picker, sample loader, error/warning banners
   ├── statement/  Header switcher (files & <Stmt>), privacy/storage/theme toggles, Reconciliation strip
   ├── ledger/     AG Grid Enterprise (<AgGridVue>) + Master/Detail + Integrated Charts + SideBar + Export
   └── details/    Transaction Inspector drawer (Parties, Remittance + SEPA tags, Refs, BkTxCd, Raw XML)
```

Layer boundaries (enforced by ESLint):

- `src/domain/camt053/` has **zero** imports from Vue, Pinia, or AG Grid.
- `src/components/ui/` remains domain-agnostic and uses `DESIGN.md` semantic tokens + `cn()`.
- `src/features/ledger/` owns all AG Grid column definitions, cell renderers, custom exact-decimal aggregations, chart presets, and Master/Detail wiring.

## 3. Target File Map

| Path                                   | Action | Responsibility                                                                                                                                                                  |
| -------------------------------------- | ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `.env.example`                         | Create | Document optional `VITE_AG_GRID_LICENSE_KEY`                                                                                                                                    |
| `src/lib/agGrid.ts`                    | Create | `AllEnterpriseModule.with(AgChartsEnterpriseModule)` registration, optional license init, `themeQuartz` light/dark theme synced to `DESIGN.md`                                  |
| `src/domain/camt053/money.ts`          | Create | Exact `bigint`-scaled `MoneyAmount` (up to 5 decimals), ISO 4217 precision, add/sub/negate/compare, fixed EU `1.234,56` formatter                                               |
| `src/domain/camt053/types.ts`          | Create | Immutable domain model (`CamtDocument`, `CamtStatement`, `CamtEntry`, `CamtBatchInfo`, `CamtTransactionDetail`, `ParsedRemittanceTags`, `ReconciliationResult`, `ParseWarning`) |
| `src/domain/camt053/encoding.ts`       | Create | `ArrayBuffer` BOM + XML declaration encoding detector (`UTF-8`, `ISO-8859-1`, `windows-1252`)                                                                                   |
| `src/domain/camt053/remittanceTags.ts` | Create | Structured tag extraction for German DK (`EREF+`/`MREF+`/`CRED+`/`SVWZ+`/`ABWA+`) & Dutch ABN AMRO (`/TRTP/.../IBAN/.../NAME/.../REMI/...`)                                     |
| `src/domain/camt053/parser.ts`         | Create | Native `DOMParser` multi-version `camt.053.001.02`–`.10` parser + `XMLSerializer` raw `<Ntry>` snippet capture                                                                  |
| `src/domain/camt053/reconcile.ts`      | Create | Booked-balance reconciliation (`OPBD`/`PRCD`/`ITBD` -> `CLBD`) & `TxsSummry` cross-checks                                                                                       |
| `src/domain/camt053/bkTxCd.ts`         | Create | Human-readable ISO 20022 Domain/Family/SubFamily lookup table                                                                                                                   |
| `src/utils/iban.ts`                    | Create | IBAN 4-char grouping formatter, canonical strip, privacy redaction mask                                                                                                         |
| `src/utils/date.ts`                    | Create | Timezone-safe ISO `YYYY-MM-DD` extractor/formatter                                                                                                                              |
| `src/utils/indexedDb.ts`               | Create | Minimal Promise wrapper around IndexedDB (`camtviewer-v1`) for opt-in local file persistence & atomic wipe                                                                      |
| `src/composables/useThemeMode.ts`      | Create | Syncs `@vueuse/core` `useDark()` with `<html class="dark">` and `data-ag-theme-mode="light\|dark"`                                                                              |
| `src/stores/statements.ts`             | Create | Pinia setup store (`shallowRef` docs, active statement, selected entry, `privacyMode`, opt-in `persistLocally`, `clearSession()`)                                               |
| `src/components/ui/`                   | Create | Reusable primitives (`UiButton.vue`, `UiBadge.vue`, `UiCopyButton.vue`, `UiBanner.vue`, `UiDrawer.vue`, `UiToggle.vue`)                                                         |
| `src/features/upload/`                 | Create | Dropzone empty state, header file picker, sample fixture loader, fatal error & non-fatal warning banners                                                                        |
| `src/features/statement/`              | Create | Workspace header, file/`<Stmt>` switcher, Privacy/Persistence/Theme/Clear controls, Account & Reconciliation strip                                                              |
| `src/features/ledger/`                 | Create | AG Grid Enterprise ledger (`LedgerGrid.vue`, `columns.ts`, `exactAgg.ts`, `chartPresets.ts`, `LedgerToolbar.vue`, `YearSwitcher.vue`, custom cell renderers & exact status bar) |
| `src/features/details/`                | Create | Transaction Inspector drawer (`EntryInspector.vue`, party/remittance/SEPA-tags/refs/BkTxCd/batch sections, `RawXmlViewer.vue`)                                                  |
| `src/App.vue`                          | Modify | Compose workspace shell, keyboard shortcuts (`/` search, `Escape` close), and upload/statement views                                                                            |

## 4. Phased Implementation Slices

### Phase 0: AG Grid Enterprise & Integrated Charts Setup

1. [ ] Remove `@tanstack/vue-virtual` and install `ag-grid-vue3`, `ag-grid-enterprise` (identical `37.x` versions), and `ag-charts-enterprise` (`15.x`).
2. [ ] Create `.env.example` with `VITE_AG_GRID_LICENSE_KEY=` and update `AGENTS.md` to reflect AG Grid Enterprise, `ag-charts-enterprise`, native `DOMParser`, opt-in IndexedDB, and ADR-0003/ADR-0004.
3. [ ] Create `src/lib/agGrid.ts`:
   - Register `AllEnterpriseModule.with(AgChartsEnterpriseModule)` via `ModuleRegistry.registerModules([...])` and call `enableDevValidations()` in dev mode.
   - Apply `LicenseManager.setLicenseKey(key)` when `import.meta.env.VITE_AG_GRID_LICENSE_KEY` is non-empty.
   - Define `camtGridTheme = themeQuartz.withParams(..., 'light').withParams(..., 'dark')` aligned with `DESIGN.md` colors, borders, sans/mono font tokens, and compact financial row height (`40px`).
4. [ ] Create `src/composables/useThemeMode.ts` using `@vueuse/core` `useDark()` defaulting to OS/browser preference (`prefers-color-scheme`), syncing `.dark` on `<html>` with `document.documentElement.dataset.agThemeMode` (`'light'` | `'dark'`).

### Phase 1: Pure TypeScript CAMT.053 Domain Core (`src/domain/camt053/`)

1. [ ] Implement `money.ts`: exact `bigint`-scaled `MoneyAmount` (supporting up to 5 fractional digits per ISO 20022), currency-mismatch guards, exact `addMoney`/`subtractMoney`/`negateMoney`/`compareMoney`, and fixed EU formatting (`1.234,56`, explicit `+`/`−` sign, currency symbol/code) + unit tests (`money.spec.ts`).
2. [ ] Define immutable domain types in `types.ts`.
3. [ ] Implement `encoding.ts` (`UTF-8` BOM, `UTF-16` BOM, `<?xml ... encoding="ISO-8859-1|windows-1252"?>` detection) + unit tests (`encoding.spec.ts`).
4. [ ] Implement `remittanceTags.ts`: non-destructive parser for German DK tags (`EREF+`, `MREF+`, `CRED+`, `DEBT+`, `COAM+`, `OAMT+`, `SVWZ+`, `ABWA+`, `ABWE+`) and Dutch ABN AMRO structured `/TRTP/.../IBAN/.../BIC/.../NAME/.../REMI/.../EREF/...` strings + unit tests (`remittanceTags.spec.ts`).
5. [ ] Implement `parser.ts` using native `DOMParser` & `XMLSerializer` supporting `camt.053.001.02` through `001.10`:
   - Namespace/version extraction + graceful fallback warning if unrecognized; clean rejection error for non-CAMT.053 ISO messages (e.g. `camt.052`, `pain.001`).
   - Version-tolerant extractors: `<Sts>` / `<Sts><Cd>`, `<BIC>` / `<BICFI>`, `<AmtDtls><TxAmt><Amt>` / `<Amt>`, `<Dbtr>` / `<Dbtr><Pty>`, `<UETR>`.
   - Counterparty resolution (`CRDT` -> `Dbtr`, `DBIT` -> `Cdtr`, fallbacks to ultimate party & `AddtlNtryInf`).
   - Remittance extraction (`Ustrd[]` preserving line order + `Strd/CdtrRefInf/Ref`) and `NOTPROVIDED` sentinel handling.
   - Batch `<Btch>` + `<TxDtls[]>` modeling without double-counting parent entry amounts.
   - Exact `<Ntry>` raw XML capture via `XMLSerializer` (pretty-indented safely as plain text when viewed).
6. [ ] Implement `reconcile.ts` (`OPBD` -> `PRCD` -> `ITBD` opening precedence, `CLBD` closing balance, booked-only `BOOK` entry summation, `TxsSummry` cross-check, exact mismatch `delta`) and `bkTxCd.ts` catalog.
7. [ ] Implement `src/utils/iban.ts` (4-char grouping, canonical copy, redaction mask `NL91 •••• •••• ••43 00`) and `src/utils/date.ts` (timezone-safe `YYYY-MM-DD`).
8. [ ] Verify all 4 synthetic fixtures in `tests/fixtures/camt053/` + malformed XML, `camt.052` rejection, ISO-8859-1 umlauts, German DK / ABN AMRO tags, and 5-decimal precision (`pnpm test:coverage`, ≥95% branch coverage on `src/domain/camt053/`).

### Phase 2: Pinia Workspace Store & Opt-In IndexedDB Persistence

1. [ ] Implement `src/utils/indexedDb.ts` (lightweight zero-dependency wrapper over browser `indexedDB`, DB `camtviewer-v1`, store `files` storing `{ id, fileName, loadedAt, buffer: ArrayBuffer }`, graceful no-op fallback if IndexedDB is unavailable in private browsing).
2. [ ] Implement `src/stores/statements.ts` (Pinia setup store):
   - Store parsed files/documents in `shallowRef` (zero deep Vue proxy wrapping on entries).
   - Track `activeFileId`, `activeStatementId`, `selectedEntryId`, `privacyMode`, `persistLocally` (defaults `false`), `isParsing`, `parseErrors`.
   - `loadFiles(files: File[])`: reads `ArrayBuffer`, parses via `parseCamt053Buffer(...)` yielding between files, updates `shallowRef`, and writes to IndexedDB **only** if `persistLocally === true`.
   - `loadSampleFixture()`: loads bundled synthetic CAMT.053 fixture(s) for zero-friction onboarding.
   - `setPersistLocally(enabled: boolean)`: when toggled ON, persists currently loaded file buffers to IndexedDB; when toggled OFF, immediately deletes all records from IndexedDB.
   - `restoreFromIndexedDb()`: runs on app boot only if user previously opted in (flag stored as boolean `camtviewer:persist-opt-in`), re-parsing stored raw buffers into memory.
   - `clearSession()`: wipes Pinia memory AND clears IndexedDB atomically.
3. [ ] Write unit tests (`statements.spec.ts`) verifying single-statement selection, multi-file loading, privacy toggle, opt-in persistence guard (zero writes when disabled), and atomic wipe.

### Phase 3: Workspace Shell, Upload Flow & Statement Reconciliation Header

1. [ ] Build domain-agnostic Tailwind primitives in `src/components/ui/`: `UiButton.vue`, `UiBadge.vue`, `UiCopyButton.vue`, `UiBanner.vue`, `UiDrawer.vue` (`<Teleport to="body">` with focus management and `Escape`), `UiToggle.vue`.
2. [ ] Build `src/features/upload/`:
   - Empty-state dropzone (`useDropZone`) accepting single/multiple `.xml` files, explaining supported `camt.053.001.02`–`001.10`, privacy guarantee ("100% in-browser · memory-only by default"), and a **Load Sample Statement** button.
   - Actionable error banner (malformed XML location or non-CAMT.053 type detected) and collapsible non-fatal parser warnings drawer/banner.
3. [ ] Build `src/features/statement/`:
   - Top bar: file & `<Stmt>` switcher (account name, IBAN tail, currency, period, `MsgPgntn` page badge when paginated), **Year Switcher** pills when loaded files or statements span multiple years (`2024`, `2025`, `2026`, `All` with entry/statement counts and `Alt+←`/`Alt+→` stepping), **Add Files**, **Privacy Redact** toggle, **Local Save (IndexedDB)** opt-in toggle with honest status indicator, **Light/Dark** toggle, **Clear Session** button, and `Local-only · No upload` badge.
   - Account & Reconciliation summary strip: formatted copyable IBAN, BIC, period (`YYYY-MM-DD` – `YYYY-MM-DD`), Opening Balance (`OPBD`/`PRCD`) -> Total Credits (`+`) / Total Debits (`−`) -> Closing Balance (`CLBD`) + `CLAV` (when present) + **Reconciled** / **Mismatch (Δ)** badge (all EU `1.234,56`, `tabular-nums`, redacted when `privacyMode` is active).

### Phase 4: AG Grid Enterprise Transaction Ledger, Filtering/Grouping & Integrated Charts (`src/features/ledger/`)

1. [ ] Build immutable flat row adapter (`toLedgerRows(statement)`) mapping `CamtEntry` to AG Grid rows with exact `MoneyAmount`, numeric sort/chart helper values (`signedNumber`, `creditNumber`, `debitNumber`), ISO `bookingDate`, derived `bookingYear` (`YYYY`) and `bookingMonth` (`YYYY-MM`), `direction` (`Credit` | `Debit`), `bkTxCdLabel`, counterparty, primary remittance, and `txDetails`.
2. [ ] Build `exactAgg.ts`: custom AG Grid `aggFuncs: { exactSum }` using `addMoney(...)` (`bigint` arithmetic) so grouped row totals (`groupTotalRow: 'bottom'`), pinned grand total (`grandTotalRow: 'pinnedBottom'`), and custom Status Bar summaries never accumulate floating-point drift.
3. [ ] Build `YearSwitcher.vue` (fast year navigation):
   - Auto-discovers all distinct years across loaded statements/files and across entries inside the active statement, displaying segmented year pills with entry counts (e.g., `All`, `2026 (412)`, `2025 (1.280)`, `2024 (980)`).
   - **Cross-statement year jump:** If loaded files/statements map to different years, selecting a year switches straight to that year's statement (and scopes the statement switcher when multiple statements exist in that year).
   - **In-statement year filter:** If the active statement spans multiple years, selecting a year immediately applies AG Grid's `bookingYear` filter model (`setFilterModel`) with zero re-parsing and updates filtered credits/debits/net totals in the toolbar/status bar.
   - Supports keyboard stepping (`Alt+←` / `Alt+→`) between available years.
4. [ ] Configure `LedgerGrid.vue` (`<AgGridVue :theme="camtGridTheme" :enableCharts="true" :masterDetail="true" :cellSelection="true" :cacheQuickFilter="true" :includeHiddenColumnsInQuickFilter="true" :popupParent="popupParent">`):
   - **Immediate Searching (2 complementary modes):**
     - **Cached Quick Filter (`:quickFilterText`)**: bound to `/` shortcut in `LedgerToolbar.vue`; filters instantaneously across visible AND hidden ISO columns (`IBAN`, `EndToEndId`, `UETR`, `MndtId`, `BkTxCd`, `AcctSvcrRef`, structured `CdtrRefInf`, full `Ustrd`).
     - **In-Grid Find (`:findSearchValue` + `findNext()`/`findPrevious()`)**: bound to `Ctrl+F` (or toggle icon in toolbar); highlights matching text directly inside cells and jumps between matches without hiding surrounding rows.
   - **Immediate Multi-Layer Filtering:**
     - **Floating Filters (`defaultColDef: { floatingFilter: true }`)**: always-visible inline filter inputs directly beneath column headers for zero-click filtering (with a toolbar toggle to collapse if desired).
     - **Multi Filter & Set Filter**: Counterparty & Category use `agMultiColumnFilter` (instant text + checkbox Set Filter); Booking Date supports `agSetColumnFilter` with `treeList: true` (`Year → Month → Day` hierarchy) alongside date-range filtering.
     - **AG Grid Advanced Filter (`:enableAdvancedFilter` + `:includeHiddenColumnsInAdvancedFilter="true"`)**: toggleable visual query bar + guided Filter Builder modal for multi-condition expressions (e.g., `Amount < -500 AND Status = 'BOOK' AND Category = 'SEPA Credit Transfer'`).
     - **One-Click Filter Pills**: `All`, `Credits`, `Debits`, `Batches`, `Reversals`, `Pending` + active filter count badge + one-click **Clear All Filters**.
   - **Immediate Grouping & Subtotals:**
     - **Row Group Panel (`rowGroupPanelShow: 'always'` when grouping enabled, toggleable)**: drag any column header into the top drop zone (`enableRowGroup: true` on `Year`, `Month`, `Booking Date`, `Counterparty`, `Category`, `Direction`, `Status`).
     - **One-Click Group Presets** in `LedgerToolbar.vue`: `Flat`, `Month (YYYY-MM)`, `Year → Month`, `Counterparty`, `Category`, `Direction` — calls `gridApi.setRowGroupColumns([...])` immediately, with Expand All / Collapse All buttons.
     - **Exact Group & Grand Totals**: `groupTotalRow: 'bottom'` and `grandTotalRow: 'pinnedBottom'` using `aggFunc: 'exactSum'` so filtered/grouped views always show exact EU `1.234,56` totals.
   - **Default visible columns:**
     - Booking Date (`YYYY-MM-DD`, `tabular-nums`, `enableRowGroup: true`, `chartDataType: 'category'`, default desc sort)
     - Counterparty (primary name + subtle IBAN subtitle; uses `agGroupCellRenderer` on batch rows; `agMultiColumnFilter`, `enableRowGroup: true`, `chartDataType: 'category'`)
     - Description / Remittance (primary `Ustrd` / `AddtlNtryInf` + structured `CdtrRefInf` badge; text floating filter)
     - Category (`BkTxCd` readable label, `agMultiColumnFilter`, `enableRowGroup: true`, `chartDataType: 'category'`)
     - Status & Flags (`BOOK`/`PDNG`/`INFO`, `Reversal`, `Batch (N)` badges, Set Filter, `enableRowGroup: true`)
     - Amount (right-aligned `tabular-nums`, EU `1.234,56` with explicit `+`/`−` sign, semantic credit color, number floating filter, custom exact comparator, `aggFunc: 'exactSum'`, `chartDataType: 'series'`)
   - **Optional / groupable columns (via AG Grid Columns Side Bar):** `Year` (`bookingYear`, `enableRowGroup: true`, Set Filter), `Month` (`bookingMonth`, `enableRowGroup: true`, Set Filter), `Direction` (`Credit`/`Debit`, `enableRowGroup: true`), Value Date, Credit Amount (`series`), Debit Amount (`series`), Entry Ref, Bank Ref (`AcctSvcrRef`), End-to-End ID, `UETR`, Mandate ID, Counterparty IBAN, Counterparty BIC, Currency, Raw `BkTxCd`.
   - **Master / Detail:** `isRowMaster: (row) => row.txDetails.length > 1`, expanding batch `<Btch>` rows into a nested Detail Grid of `<TxDtls>` (Counterparty, IBAN, EndToEndId, Remittance, EU Signed Amount) without double-counting parent totals.
   - **Side Bar:** `columns` and `filters` tool panels (collapsed by default for full ledger width).
   - **Integrated Charts (`ag-charts-enterprise`):**
     - Ad-hoc charting from any selected cell range via Context Menu -> **Chart Range**.
     - Toolbar **Charts** menu with one-click preset charts (`createRangeChart` / `createPivotChart` rendered in a collapsible chart dock): **Monthly Cashflow (Column)**, **Daily Net Cashflow (Column)**, **Credits vs Debits by Category (Bar)**, and **Top Counterparties (Bar)** — themed to match light/dark mode.
   - **Status Bar:** Total Rows, Filtered Rows, Selected Range Count, and custom **Exact Range Sum** component (EU `1.234,56`).
   - **Toolbar & Export:** Quick Filter (`/`), Find (`Ctrl+F`), Advanced Filter toggle, Floating Filters toggle, Group Preset selector (`Flat` / `Month` / `Year → Month` / `Counterparty` / `Category`), quick-filter pills, **Export Excel (`.xlsx`)**, **Export CSV (`.csv`)**, **Charts** menu, and **Reset View**.
   - **Context Menu:** Inspect Entry, Copy Counterparty IBAN, Copy End-to-End ID, Copy Signed Amount, Group by This Column, Filter by This Value, Chart Range, Export Selection.
5. [ ] Keyboard & selection ergonomics: `/` focuses Quick Filter, `Ctrl+F` opens in-grid Find, `Alt+←`/`Alt+→` switches years, `↑`/`↓` navigates rows, `Enter` or row click opens `EntryInspector.vue`, `Escape` closes inspector/Find or clears active search.

### Phase 5: Transaction Inspector Drawer (`src/features/details/`)

1. [ ] Build `EntryInspector.vue` (slide-over drawer opened on row click / `Enter`, with prev/next entry steppers and `Escape` close):
   - Header: exact EU signed amount (`1.234,56`), currency, status/reversal/batch badges.
   - **Dates & Booking:** Booking Date, Value Date, Entry Ref, `AcctSvcrRef`.
   - **Counterparty & Agents:** Primary + Ultimate Debtor/Creditor name, formatted copyable IBAN (respecting `privacyMode`), BIC/Agent.
   - **Remittance & Parsed SEPA Tags:** Structured Creditor Reference (`CdtrRefInf/Ref`) with copy button, parsed Dutch/German SEPA tags (`EREF`, `MREF`, `CRED`, `SVWZ`, `TRTP`, `REMI`) as clean key-value rows when detected, plus full raw multi-line `Ustrd` and `AddtlNtryInf`.
   - **ISO 20022 References & Codes:** `EndToEndId`, `MsgId`, `PmtInfId`, `TxId`, `MndtId`, `UETR`, and `BkTxCd` human-readable label + raw code (`Domn/Fmly/SubFmlyCd` + `Prtry`).
   - **Batch Breakdown:** Compact summary list when `txDetails.length > 1`.
   - **Raw XML Tab (`RawXmlViewer.vue`):** Safe text-interpolated `<pre><code>` view of the serialized `<Ntry>...</Ntry>` XML snippet with one-click copy (never `v-html`).

### Phase 6: Privacy Redact Mode, Hardening & Full Verification

1. [ ] Wire **Privacy / Redact Mode** across header account summary, AG Grid cell renderers (`gridApi.refreshCells({ force: true })`), Integrated Charts notice (hide/mask active chart when redacting), and `EntryInspector.vue`.
2. [ ] Configure Vite manual vendor chunks (`vite.config.ts`) separating `ag-grid` / `ag-charts` chunks for fast incremental builds and clean caching.
3. [ ] Write comprehensive Playwright E2E suite (`tests/e2e/`):
   - Load `camt053-v02-basic.xml`, `camt053-v08-modern.xml`, `camt053-v08-batch.xml`, and `camt053-v02-multi-stmt-mismatch.xml`.
   - Verify EU `1.234,56` formatting, reconciliation badges (matched vs `−10,00` mismatch), `<Stmt>` switcher & fast Year Switcher (including multi-year fixture), batch Master/Detail expansion, Floating Filters, cached Quick Filter (matching hidden `UETR`/`IBAN`), in-grid Find, Advanced Filter builder, one-click Row Grouping (`Month` / `Counterparty` / `Category`) with exact `groupTotalRow`/`grandTotalRow`, Integrated Chart open/close, Excel/CSV export trigger, Transaction Inspector + parsed SEPA tags + Raw XML tab, Privacy Redact toggle, Opt-in IndexedDB reload survival + Clear Session wipe, and Light/Dark mode toggle.
   - Run `@axe-core/playwright` WCAG AA checks across empty state, loaded ledger (light & dark), and open inspector drawer.

## 5. Risks & Mitigations

| Risk                                                         | Mitigation                                                                                                                                                                                                                                                                                                                               |
| ------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Very large XML files (>30 MB) on main thread**             | Native `DOMParser` handles typical bank statements (<10 MB) in tens of milliseconds. Yield between multi-file drops and show a clear loading state; if 50 MB+ corporate archives become a requirement later, swap parser internals behind `src/domain/camt053/parser.ts` via a future Worker ADR without touching UI or store contracts. |
| **AG Grid Enterprise trial notice & bundle size**            | Optional `VITE_AG_GRID_LICENSE_KEY` via `.env.local` (documented in `.env.example`). Separate AG Grid / AG Charts into dedicated Vite chunks so app code stays tiny and fast to rebuild.                                                                                                                                                 |
| **Opt-in IndexedDB accidental data retention**               | Default `persistLocally` to `false`. Never write to IndexedDB until explicitly toggled ON; show a visible indicator when local storage is active; toggling OFF or clicking **Clear Session** wipes IndexedDB immediately.                                                                                                                |
| **AG Grid + `@axe-core/playwright` third-party ARIA quirks** | Audit every app surface with axe-core; fix all app-owned issues immediately and document any verified upstream AG Grid widget exceptions narrowly rather than disabling axe globally.                                                                                                                                                    |

## 6. Verification Plan

| Gate             | Command              | Target                                                                                                                                                                                |
| ---------------- | -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Peer deps        | `pnpm peers check`   | 0 peer issues (`ag-grid-vue3` === `ag-grid-enterprise`)                                                                                                                               |
| Static checks    | `pnpm check`         | 0 `vue-tsc`/`tsc`, ESLint (including domain & UI boundary rules), or Prettier errors                                                                                                  |
| Unit & coverage  | `pnpm test:coverage` | All domain, money, encoding, SEPA tag, parser, reconciliation, and store tests pass; ≥95% branch coverage on `src/domain/camt053/`                                                    |
| Production build | `pnpm build`         | Clean Vite build with vendor chunks                                                                                                                                                   |
| E2E & WCAG AA    | `pnpm test:e2e`      | All Chromium flows (upload, reconcile, AG Grid Master/Detail/Charts/Export, inspector + Raw XML, opt-in IndexedDB wipe, dark/privacy modes) pass with 0 console or WCAG AA violations |
