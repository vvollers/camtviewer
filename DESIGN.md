# DESIGN.md — CAMT.053 Statement Viewer ("Nordic Ledger")

Visual design system contract for the CAMT.053 Bank Statement Viewer.

- **Approved Visual Direction:** **Nordic Ledger** (_Crisp Swiss-Dutch Financial Paper_)
- **Reference Mockup:** `agentdocs/research/mockups/nordic-ledger.png`
- **Surface Mode:** **Operate** — high-density analytical workspace where chrome recedes so balances, dates, counterparties, and remittance references scan effortlessly.
- **Navigation Shell:** Compact top utility bar (`48px`) with file/`<Stmt>` dropdown switcher -> horizontal hairline Account & Reconciliation ribbon -> full-width **AG Grid Enterprise** ledger + docked right-hand Transaction Inspector (`330px`–`360px`) and AG Grid Side Bar rail.
- **Default Color Polarity:** Follows OS/browser preference (`prefers-color-scheme`) via `@vueuse/core` `useDark()`, with a manual Light/Dark toggle synchronized to `<html class="dark">` and `data-ag-theme-mode="light|dark"`.

## 1. Color & Surface Hierarchy

All UI components consume semantic tokens defined in `src/assets/main.css` (`@theme inline` backed by `:root` / `.dark` CSS variables). AG Grid Enterprise uses `themeQuartz.withParams(..., 'light').withParams(..., 'dark')` mapped to the exact same palette.

| Role                     | Token                              | Light Value           | Dark Value            | Usage                                                                               |
| ------------------------ | ---------------------------------- | --------------------- | --------------------- | ----------------------------------------------------------------------------------- |
| Canvas                   | `bg-canvas`                        | `#f6f8fa`             | `#090d14`             | Application backdrop                                                                |
| Surface                  | `bg-surface`                       | `#ffffff`             | `#0f1520`             | Primary ledger grid, header, inspector pane                                         |
| Surface Subtle           | `bg-surface-subtle`                | `#f1f5f9`             | `#131b2a`             | Toolbars, table headers, side bar rail, chips                                       |
| Surface Hover / Selected | `bg-surface-hover`                 | `#eff6ff`             | `#162338`             | Active/selected ledger row & interactive hover                                      |
| Border                   | `border-border`                    | `#e2e6ec`             | `#1e293b`             | Structural 1px hairlines                                                            |
| Border Strong            | `border-border-strong`             | `#cbd5e1`             | `#2d3b52`             | Inputs, buttons, active panel dividers                                              |
| Ink Primary              | `text-ink`                         | `#0f172a`             | `#f1f5f9`             | Headings, amounts, counterparty names                                               |
| Ink Secondary            | `text-ink-secondary`               | `#334155`             | `#cbd5e1`             | Remittance descriptions, details                                                    |
| Ink Muted                | `text-ink-muted`                   | `#475569`             | `#94a3b8`             | Column headers, metadata labels (≥ 4.5:1 on surface)                                |
| Accent                   | `bg-accent` / `text-accent`        | `#1d4ed8`             | `#38bdf8`             | Primary CTA, focus rings, active tab, selected row indicator (`2px` inset left bar) |
| Accent Hover             | `bg-accent-hover`                  | `#1e40af`             | `#7dd3fc`             | Primary button hover                                                                |
| Credit                   | `text-credit` / `bg-credit-soft`   | `#047857` / `#ecfdf5` | `#34d399` / `#064e3b` | Incoming credits & Reconciled badge (always paired with `+` or checkmark icon)      |
| Debit                    | `text-ink`                         | `#0f172a`             | `#f1f5f9`             | Everyday outgoing debits (paired with `−`; avoids red-alert fatigue)                |
| Warning                  | `text-warning` / `bg-warning-soft` | `#b45309` / `#fffbeb` | `#fbbf24` / `#451a03` | Pending (`PDNG`), reversals (`RvslInd`), balance mismatch (`Δ`)                     |
| Danger                   | `text-danger` / `bg-danger-soft`   | `#b91c1c` / `#fef2f2` | `#f87171` / `#450a0a` | Fatal XML parse errors, destructive clear actions                                   |

## 2. Typography & Numeric Precision

- **UI Sans (`--font-sans`):** System grotesque sans stack for razor-sharp DPI rendering and zero webfont delay in offline/local environments.
- **Data Mono (`--font-mono`):** Reserved strictly for identifiers and code — IBANs, BICs, `BkTxCd`, `EndToEndId`, `UETR`, `RF` references, ISO dates, and raw `<Ntry>` XML snippets.
- **Fixed rem scale (tight 1.125–1.2 ratio):**
  - Statement Account Heading: `1rem` (`16px`, font-semibold, `-0.015em` tracking)
  - Reconciliation Balance Figure: `0.9375rem`–`1.25rem` (semibold/bold, `tabular-nums`)
  - Body / Ledger Cell: `0.8125rem`–`0.875rem` (`13px`–`14px`, crisp scan density)
  - Dense Metadata / Table Header / Status Bar: `0.75rem` (`12px`, font-medium)
- **Tabular numerals:** Mandatory (`tabular-nums`) on every monetary amount, balance, date, row count, and range sum.
- **Number & Date Formatting (locked by ADR-0004):**
  - Fixed European separators: `18.450,00 EUR`, `+13.650,50`, `−9.947,75` (explicit `+` / typographic `−` U+2212 in UI; ASCII `-` when copying numeric values).
  - Unambiguous ISO dates: `YYYY-MM-DD`.
  - Right-align all monetary columns and their column headers; left-align text columns.

## 3. Spatial Layout & Elevation

- **Top Utility Bar (`48px`):** Brand mark, compact File/`<Stmt>` selector dropdown, `Local-only · Memory` (or `IndexedDB`) indicator, Privacy Redact toggle, Save Local toggle, Light/Dark toggle, primary `+ Load XML` button, and `Clear` button.
- **Account & Reconciliation Ribbon:** Account name, copyable 4-char grouped IBAN, BIC, detected schema version on left; inline vertical-hairline-separated Opening (`OPBD`/`PRCD`), Credits, Debits, Closing (`CLBD`), and `Reconciled` / `Mismatch Δ` badge (`CLAV` sub-line when present) on right. Never wrap these metrics in nested card grids.
- **Main Split Workspace:**
  - **AG Grid Enterprise Ledger (`flex-1`):** Toolbar (`/` Quick Filter, preset filter pills, Group By, Charts menu, Export Excel/CSV) -> `40px`–`44px` grid rows with Master/Detail batch expansion -> slim right AG Grid Side Bar rail (`Columns` / `Filters`) -> bottom Status Bar (row counts + exact-decimal range sum).
  - **Transaction Inspector (`330px`–`360px`):** Docked right pane on wide desktops (overlays as slide-over drawer on narrow viewports) with `Details` / `ISO Refs` / `Raw XML` tabs, counterparty/SEPA-tag breakdown, and `Escape` close.
- **Single elevation mechanism:** Crisp `1px` hairlines (`border-border`) on panels, ribbons, and tables; soft offset shadow reserved strictly for floating popovers, dropdown menus, and dialogs.
- **Radii:** `rounded-lg` (8px) for dialogs/empty-state dropzone, `rounded-md` (6px) for inputs and buttons, `rounded-full` for compact status pills.

## 4. Component States, Motion & Accessibility

- **Complete states:** Every interactive primitive in `src/components/ui/` implements `default`, `hover`, `focus-visible`, `active`, `disabled`, and `selected`/`error` as applicable.
- **Icons:** `@lucide/vue` exclusively with consistent `stroke-width="1.75"` (no raw emoji or unicode glyphs standing in for icons).
- **Motion:** Functional state transitions only (`150ms–200ms ease-out`). No page-load choreography. Respect `prefers-reduced-motion: reduce`.
- **WCAG AA floor:** Body and muted labels ≥ 4.5:1 contrast, large text/UI controls ≥ 3:1; verified automatically with `@axe-core/playwright` in `tests/e2e/` across both light and dark modes.
- **No decorative clutter:** No eyebrow kickers above headings, no nested card grids, no gradient text, no one-sided decorative bars on rounded cards (only flat ledger rows use a `2px` left selection hairline).
