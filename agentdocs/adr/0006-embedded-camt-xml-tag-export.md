# ADR-0006: Persist Tags Inside Exported CAMT.053 XML via ISO 20022 `<SplmtryData>`

- **Status:** Accepted
- **Date:** 2026-12-19
- **Owners:** User + Engineering Agent

## Context

Tags created in the application are stored in browser `localStorage` (`camtviewer:tags:v1`, ADR-0005). Users also need a portable way to save and reload their tagged work as a single self-contained CAMT.053 `.xml` file that can be archived, shared across browsers/machines, and re-opened directly in the viewer without losing bank statement fidelity.

## Decision

1. **Use ISO 20022's standard `<SplmtryData>` extension element under `<BkToCstmrStmt>`:**
   - Append a `<SplmtryData>` element containing `<PlcAndNm>/Document/BkToCstmrStmt</PlcAndNm>` and `<Envlp>` wrapping a namespaced `<CamtViewerTags xmlns="urn:camtviewer:tags:v1" version="1">` payload:
     ```xml
     <SplmtryData>
       <PlcAndNm>/Document/BkToCstmrStmt</PlcAndNm>
       <Envlp>
         <CamtViewerTags xmlns="urn:camtviewer:tags:v1" version="1">
           <Tag id="vat" name="VAT" color="amber"/>
           <Entry fp="fp_..." stmt="0" ntry="2">
             <TagRef id="vat"/>
           </Entry>
         </CamtViewerTags>
       </Envlp>
     </SplmtryData>
     ```
2. **Preserve original bank statement elements untouched:**
   - Never mutate `<GrpHdr>`, `<Stmt>`, `<Bal>`, `<Ntry>`, `<Amt>`, or `<RmtInf>` elements.
   - Entry fingerprints, balance reconciliation, and raw `<Ntry>` XML remain 100% identical after export.
   - Exported files always serialize as UTF-8 (`<?xml version="1.0" encoding="UTF-8"?>`) so international characters in tag names survive round-trips cleanly.
   - Re-exporting an already-tagged file replaces the existing `urn:camtviewer:tags:v1` `<SplmtryData>` node idempotently without duplicating it.
3. **Automatic, non-destructive import on file load:**
   - `parseCamt053Xml` detects `urn:camtviewer:tags:v1` inside `<SplmtryData>/<Envlp>` and attaches sanitized `embeddedTags` to `CamtDocument`.
   - Uploading a tagged XML merges tag definitions (deduplicating case-insensitively by tag name) and unions entry tag assignments into `useTagsStore` as a single undoable action persisted to `localStorage`.
   - Restoring files from IndexedDB on page boot skips re-importing embedded tags so newer `localStorage` tag edits are never overwritten.
4. **Scope of exported `<Entry>` records:**
   - Export includes tag definitions (`<Tag>`) plus `<Entry>` assignments **strictly for entries belonging to the exported XML file** (never leaking fingerprints from other loaded files).

## Consequences

- **Positive:** Valid ISO 20022 extension point (`camt.053.001.03`–`001.10`) and harmless to standard XML parsers in `.02`; original bank data remains auditable and byte-faithful; portable single-file workflow.
- **Negative / Tradeoffs:** Strict XSD validators locked strictly to `camt.053.001.02` predate `<SplmtryData>` (added in `001.03`), though DOM/SAX parsers ignore it safely.
- **Invariants:**
  - `src/domain/camt053/embeddedTags.ts` has zero Vue/Pinia imports.
  - All XML construction uses `createElementNS` / `setAttribute` / `textContent` and `XMLSerializer` (never raw string concatenation).
