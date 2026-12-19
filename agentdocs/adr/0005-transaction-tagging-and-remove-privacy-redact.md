# ADR-0005: Transaction Tagging with LocalStorage Persistence and Removal of Privacy Redact Mode

- **Status:** Accepted
- **Date:** 2026-12-19
- **Owners:** User + Engineering Agent

## Context

Users analyzing bank statements need to categorize, review, and cross-reference individual and bulk transactions with custom tags (e.g., `VAT`, `Hosting`, `Reviewed`, `Payroll`), filter the ledger by tag combinations, and retain their tagging work across browser reloads without losing effort.

Additionally, the user decided that the Privacy / Redact Mode toggle is unnecessary overhead for this application and requested its complete removal.

## Decision

1. **Deterministic zero-PII record fingerprinting (`src/domain/camt053/fingerprint.ts`):**
   - `CamtEntry.id` is session-scoped per file upload (`file-<ts>-<seq>-stmt-0-ntry-<i>`), which does not survive re-uploads or overlapping bank exports.
   - Each entry now receives a deterministic `fingerprint` computed strictly inside `src/domain/camt053/` using FNV-1a 64-bit hashing:
     - Primary anchor: `accountKey` (`IBAN` or `otherId`) + `acctSvcrRef` when `acctSvcrRef` is present and unique within the statement.
     - Fallback tuple: `accountKey` + `bookingDate` + `valueDate` + `creditDebit` + exact `amount` (`minorUnits`/`scale`/`currency`) + `entryRef` + `endToEndId` + `structuredRef` + `counterparty` identifier + `primaryRemittance` + duplicate occurrence index within the statement.
2. **Tag persistence in `localStorage` (`camtviewer:tags:v1`):**
   - Supersedes the strict `localStorage` prohibition in ADR-0004 **specifically for user tag definitions and opaque fingerprint-to-tag assignments**.
   - Raw bank XML statements continue to follow ADR-0004 (memory-only by default, opt-in IndexedDB).
   - No IBANs, counterparty names, remittance text, or amounts are written to `localStorage`; only opaque record fingerprint hashes and user tag labels/colors are stored.
   - Clicking **Clear** (Clear Session) clears loaded statements without wiping saved tags in `localStorage`; an explicit **Clear all tags** action is provided inside the Tag Rail.
3. **Hybrid Tagging UX (Option B + Option C + Floating Bulk Bar):**
   - **Left Tag Rail (Option B):** Collapsible left sidebar showing `All`, `Untagged`, `Tagged`, `Match: Any | All | Not` filter mode, all user tags with live counts, and tag CRUD (create, rename, recolor, delete, clear all).
   - **Keyboard-First Tag Command Palette (Option C):** `T` opens a unified tri-state tag editor modal with 3-way scope switching (`Focused (1)` / `Selected (N)` / `Filtered (M)`), type-to-search/create, numeric `1–9` toggle shortcuts, `Tab` scope cycling, and `Enter` apply. `Shift+T` opens/focuses the Left Tag Rail filter.
   - **Floating Bulk Action Bar (Option A):** AG Grid Enterprise multi-row checkboxes (`mode: 'multiRow'`, `selectAll: 'filtered'`, `enableClickSelection: false`) reveal a centered floating pill above the status bar for bulk Add / Remove / Edit / Select all filtered / Clear selection, paired with a toolbar `Tag N filtered…` trigger and a 10-step **Undo** toast.
   - **Single-record editing:** Inline `+` / tag pills in the `Tags` column, a dedicated `Tags` section in `EntryInspector`, and right-click context menu actions.
4. **Complete removal of Privacy Redact Mode:**
   - Remove `privacyMode` / `togglePrivacyMode` from `useStatementsStore`, `redactIban` from `src/utils/iban.ts`, the `Redact` toggle from `WorkspaceHeader.vue`, and all conditional redaction paths across `ReconciliationRibbon`, `LedgerGrid`, `LedgerToolbar`, `columns.ts`, cell renderers, `ExactRangeStatusPanel`, `EntryInspector`, `RawXmlViewer`, `App.vue`, and tests.

## Consequences

- **Positive:** Tagging survives page reloads and re-uploads even when IndexedDB statement persistence is off; zero bank PII leaks into `localStorage`; keyboard power users and mouse users both have fast single and bulk tagging workflows; cleaner component code with all redaction branches eliminated.
- **Negative / Tradeoffs:** `localStorage` has a ~5 MB browser quota (sufficient for tens of thousands of tagged fingerprints; schema-versioned as `v1` so migration to IndexedDB or JSON sync remains straightforward).
- **Invariants:**
  - `src/domain/camt053/fingerprint.ts` remains pure TypeScript with zero Vue/Pinia/DOM dependencies.
  - All tag names are rendered via Vue text interpolation (`{{ ... }}`), never `v-html`.
  - AG Grid `rowData` remains frozen (`Object.freeze` + `shallowRef`); tag updates refresh only the `tags` column cells and filter values.
