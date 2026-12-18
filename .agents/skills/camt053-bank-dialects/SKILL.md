---
name: camt053-bank-dialects
description: Real-world European bank CAMT.053 dialect quirks (Dutch ING/Rabobank/ABN AMRO, German DK/Sparkasse, SEPA structured refs, legacy ISO-8859-1 encodings, missing optional nodes, batch/reversal edge cases). Use when hardening the parser, writing normalization heuristics, or debugging real-world CAMT.053 edge cases.
---

# CAMT.053 Real-World Bank Dialects Skill

ISO 20022 XSD schemas leave wide optionality. Real bank exports vary significantly across countries and institutions. Follow these defensive normalization rules without coupling the core model to any single bank.

## 1. Character Encoding & BOM Quirks

- Although UTF-8 is standard, legacy exports from some European banks declare `encoding="ISO-8859-1"` or `encoding="windows-1252"` (causing umlauts `ä/ö/ü`, `ß`, `ë`, `€` to corrupt if decoded blindly as UTF-8).
- **Rule:** Read uploaded `File` as `ArrayBuffer` first. Inspect the leading 200 ASCII bytes for `<?xml ... encoding="..."?>` and UTF-8/UTF-16 BOMs before decoding with `new TextDecoder(detectedEncoding)`.

## 2. Opening Balance Code (`OPBD` vs `PRCD`)

- Many Dutch (Rabobank, ING) and German (DK / Sparkasse / Volksbank) exports emit `PRCD` (_Previously Closed Booked_) instead of `OPBD` (_Opening Booked_) for the starting balance.
- Some intraday or multi-page statements emit `ITBD` (_Interim Booked_).
- **Reconciliation precedence:** Opening balance = `OPBD` -> fallback `PRCD` -> fallback `ITBD` (record which balance code was used). Closing balance = `CLBD` -> fallback `ITBD`.

## 3. Dutch Bank Quirks (ING, Rabobank, ABN AMRO, Triodos)

- **ABN AMRO:** Frequently places rich free-text metadata (SEPA tags like `/TRTP/SEPA OVERBOEKING/IBAN/.../NAME/.../REMI/...`) inside `<AddtlNtryInf>` on `camt.053.001.02` files, sometimes even when `TxDtls` is sparse. Preserve raw `AddtlNtryInf` cleanly and consider optional structured display without mutating raw text.
- **Rabobank:** Often uses `camt.053.001.02` with `PRCD` + `CLBD`, puts `NtryDtls/TxDtls/Refs/EndToEndId` as `NOTPROVIDED` when empty (treat literal `"NOTPROVIDED"` as absent for UI display, while keeping raw value in inspector).
- **ING:** Commonly exports multi-line `<Ustrd>` or long concatenated remittance lines, and uses `BkTxCd/Prtry` alongside standard `Domn/Fmly/SubFmlyCd` for proprietary domestic codes.

## 4. German DK (Deutsche Kreditwirtschaft) Quirks

- Heavy use of SEPA structured tags inside `<Ustrd>` (`EREF+... MREF+... CRED+... SVWZ+... ABWA+...`) on `camt.053.001.02` and `.08` exports.
- Direct debits (`PMNT/IDDT/ESDD` or `PMNT/RDDT/ESDD`) often include `MndtId` (Mandate ID) and `CdtrSchmeId` (Creditor Identifier `DE98ZZZ...`) inside `TxDtls/Refs` and `RltdPties/Cdtr` — surface these clearly in the Transaction Inspector.
- Batch bookings (`Btch`) may have `NtryDtls` with `<Btch><NbOfTxs>` present **without** individual `<TxDtls>` children (when the customer's bank contract disables batch breakdown). Display the batch count badge cleanly without assuming `TxDtls.length === NbOfTxs`.

## 5. Common Null / Placeholder Sentinels

- `<EndToEndId>NOTPROVIDED</EndToEndId>` is required by SEPA rules when no End-to-End ID was supplied. Do not clutter the ledger summary column with `NOTPROVIDED`; omit it from summaries while showing the literal value in the raw inspector.
- Missing `<FrToDt>`: Many banks omit statement-level `FrToDt`; derive display period from opening/closing balance dates or min/max `BookgDt` as a fallback (labeled as derived).
- Date vs DateTime: `<BookgDt>` and `<ValDt>` can contain either `<Dt>2026-12-01</Dt>` or `<DtTm>2026-12-01T00:00:00+01:00</DtTm>`. Always normalize both while preserving the ISO date (`YYYY-MM-DD`) without timezone-shifting into the previous day (never pass a bare `YYYY-MM-DD` string through `new Date(...).toLocaleDateString()` without UTC/date-only handling!).

## 6. Pagination & Multi-Statement Files

- `GrpHdr/MsgPgntn` (`PgNb`, `LastPgInd`) indicates a paginated statement split across multiple XML files. Surface page number and `LastPgInd=false` clearly so users know more files belong to the same statement.
- A single XML file may contain multiple `<Stmt>` elements (different accounts, currencies, or consecutive daily statements). Always model parsed output as `statements: CamtStatement[]` rather than a single statement.
