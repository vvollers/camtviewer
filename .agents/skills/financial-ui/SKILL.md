---
name: financial-ui
description: UX, visual hierarchy, typography, tabular numeric alignment, keyboard navigation, accessibility, and privacy patterns for a high-density CAMT.053 bank statement viewer. Use when designing or reviewing UI layouts, ledger tables, filters, detail drawers, or empty/error states.
---

# Financial UI & Bank Statement UX Skill

## 1. Information Hierarchy

A bank statement viewer is an analytical workspace, not a marketing site. Prioritize scan speed, precision, and auditability:

1. **Workspace header / statement selector:** Loaded file(s) and statement selector (one XML file may contain multiple `<Stmt>` accounts/periods), local-only privacy indicator, quick **Load File** and **Clear Session** actions.
2. **Account & Balance Summary strip:**
   - Account name / formatted IBAN (copyable) / BIC / statement period (`FrToDt` or entry date span) / currency.
   - Reconciliation summary: **Opening Balance** -> **Total Credits (+)** / **Total Debits (-)** -> **Closing Balance**, plus an explicit **Reconciled** / **Mismatch (Δ)** badge.
3. **Filter & Search bar:** Instant search across counterparty, IBAN, remittance text, end-to-end ID, and amount; filters for Credit/Debit, booking status (`BOOK`/`PDNG`/`INFO`), date range, and amount range. Show active filter count and filtered subtotal alongside total count.
4. **Transaction Ledger (main surface):** High-density, scannable rows showing booking/value date, counterparty + summary remittance, status/batch badge, and right-aligned signed amount.
5. **Transaction Inspector (side drawer or split pane):** Full structured breakdown of the selected entry — counterparties & accounts, structured (`CdtrRefInf`) & unstructured remittance lines, ISO 20022 references (`EndToEndId`, `MsgId`, `TxId`, `UETR`, `AcctSvcrRef`), `BkTxCd` code breakdown, expandable batch child transactions (`TxDtls`), and a toggleable **Raw XML** snippet view for power users/accountants.

## 2. Typography & Numeric Precision

- **Tabular numerals everywhere:** Apply `font-variant-numeric: tabular-nums` (`tabular-nums`) to every amount, balance, date, count, and IBAN so decimal points and digits align vertically down every column.
- **Right-align all monetary columns** (including column headers). Left-align text columns (counterparty, description, reference).
- **Formatting:**
  - Format amounts from exact decimal strings using the currency's fraction digits (respecting ISO 4217: EUR/USD = 2, JPY = 0, KWD = 3, and preserve extra precision if XML specifies >2 non-zero decimals).
  - Format IBANs in 4-character groups (`NL91 ABNA 0417 1643 00`) for readability while copying the unspaced canonical IBAN to clipboard.
  - Use monospace (`font-mono`) for IBANs, BICs, reference IDs, `BkTxCd`, and raw XML snippets.
- **Sign & color semantics:**
  - Never rely on color alone to distinguish credits vs debits. Always pair semantic color (e.g. muted emerald for credits, neutral-strong or muted rose for debits) with an explicit `+` / `−` sign (note: true typographic minus `−` U+2212 or ASCII `-` consistently; use ASCII `-` when copying numeric values).
  - Visually distinguish `PDNG` (pending), `INFO` (informational), and `RvslInd` (reversal) rows so users never mistake them for ordinary booked entries.

## 3. Interaction & Keyboard Ergonomics

- **Drag-and-drop anywhere** on the empty state (and via header trigger once loaded) supporting `.xml` and multi-file drops.
- **Keyboard navigation:**
  - `↑` / `↓` (or `j` / `k` when not typing in an input) moves row selection in the ledger.
  - `Enter` opens/focuses the Transaction Inspector; `Escape` closes drawers/modals and restores focus cleanly.
  - `/` focuses the transaction search input.
- **One-click copy** with subtle confirmation feedback on IBANs, EndToEndIds, structured creditor references, and amounts.
- **Zero layout shift:** Reserve stable column widths and use fixed/predictable row heights in the ledger.

## 4. Empty, Loading, Warning & Error States

- **Empty state:** Clear dropzone explaining supported formats (`camt.053.001.02`–`001.10`), a prominent reassurance that files stay 100% in the browser, and an optional "Load sample statement" action using a bundled synthetic fixture so users can explore immediately.
- **Loading state:** Show non-blocking progress indicator while the Web Worker parses large files.
- **Non-fatal parser warnings:** Display a collapsible warning banner (e.g., unknown schema version, balance mismatch delta, skipped malformed entry) without blocking access to parsed transactions.
- **Fatal parse errors:** Show actionable error copy (e.g., "Not a CAMT.053 document — detected `camt.052`", or XML syntax error line/column) instead of raw stack traces.

## 5. Privacy-First UX Details

- Show a subtle, honest "Local-only · No upload" indicator in the header.
- Provide a prominent **Clear / Close Statement** button that drops all loaded statements from Pinia memory immediately.
- Consider a **Privacy / Redact Mode** toggle (blurs or masks amounts, counterparty names, and IBANs for screen-sharing or demos) when planning advanced features.
- Verify contrast ratios (WCAG AA minimum, 4.5:1 for normal text), focus-visible outlines on all interactive controls, and proper `aria-sort` / `aria-selected` / `aria-expanded` attributes.
