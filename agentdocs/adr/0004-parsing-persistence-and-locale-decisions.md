# ADR-0004: Main-Thread DOMParser, Single-Statement Scope, Opt-In IndexedDB, and EU Formatting

- **Status:** Accepted
- **Date:** 2026-12-18
- **Owners:** User + Planning Agent

## Context

Before implementing Phase 1 of the CAMT.053 Statement Viewer, four cross-cutting architectural decisions needed confirmation: XML parsing runtime, multi-statement viewing model, browser persistence, and locale/formatting defaults.

## Decision

1. **Native browser `DOMParser` on the main thread (zero extra XML dependency):**
   - Decode uploaded `File` bytes (`ArrayBuffer`) via `src/domain/camt053/encoding.ts` (BOM + `<?xml encoding="..."?>` detection) and parse with native `new DOMParser().parseFromString(text, 'application/xml')`.
   - Use native `XMLSerializer` to extract exact `<Ntry>` raw XML snippets for the Transaction Inspector.
   - Yield to the browser event loop between files during multi-file drops.
   - Keeps zero third-party XML parser dependencies and matches Vitest's `jsdom` `DOMParser` 1-to-1.
2. **Single active statement browsing model:**
   - Multiple XML files (and multi-`<Stmt>` files) can be loaded into the session, with a clean switcher in the workspace header.
   - The AG Grid ledger and balance reconciliation strip always scope to **one active `<Stmt>`** at a time, guaranteeing single-currency balance math and a clear mental model.
3. **Memory-only default with explicit opt-in IndexedDB persistence:**
   - By default, loaded statements live strictly in Pinia memory (`shallowRef`) and vanish on page reload.
   - Users may explicitly opt in to local browser persistence ("Save workspace locally in IndexedDB"). When enabled, raw file bytes + filenames are stored in a dedicated IndexedDB store (`camtviewer-v1`) and reloaded cleanly on startup.
   - Disabling persistence or clicking **Clear Session** immediately purges both Pinia memory and IndexedDB.
   - Never use `localStorage` or `sessionStorage` for bank statement contents.
4. **English UI copy with fixed European number formatting and ISO dates:**
   - All UI copy is English.
   - Monetary amounts format using fixed European separators (`1.234,56`, comma decimal, period thousands) paired with ISO 4217 currency code and explicit `+`/`−` sign.
   - Dates format as unambiguous ISO `YYYY-MM-DD` (never timezone-shifted from date-only XML values).

## Alternatives Considered

| Topic                | Alternative                                          | Why Rejected                                                                                                       |
| -------------------- | ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| XML Parser           | `fast-xml-parser` or `saxes` in Web Worker           | User prefers zero extra XML dependency and native `DOMParser` for typical statement sizes (<10 MB)                 |
| Multi-statement view | Merged combined ledger across files per IBAN         | User prefers single-statement scope for v1 clarity and exact per-statement reconciliation                          |
| Persistence          | Strict memory-only (no reload survival)              | Opt-in IndexedDB gives returning users convenience while keeping privacy-first memory-only default                 |
| Locale               | Multi-language `vue-i18n` or browser-auto separators | Fixed English + EU `1.234,56` + `YYYY-MM-DD` is unambiguous for European SEPA/CAMT.053 users without i18n overhead |

## Consequences

- **Positive:** Zero extra XML library; exact browser/Vitest DOM parity; crystal-clear single-currency reconciliation; privacy-by-default with optional reload convenience.
- **Negative / Tradeoffs:** Very large files (>30 MB) parsed on the main thread may cause a brief parse pause (can be revisited via a future Worker + streaming parser ADR if needed).
- **Invariants:**
  - IndexedDB writes MUST NOT occur unless the user has explicitly toggled local persistence on.
  - Clearing the session MUST wipe both Pinia state and any IndexedDB records atomically.
