---
name: camt053-domain
description: ISO 20022 CAMT.053 bank statement domain rules, schema versions (001.02 through 001.10), exact decimal money math, balance reconciliation, batch entries, security, and fixture testing. Use whenever designing, parsing, validating, or testing CAMT.053 XML data.
---

# CAMT.053 Domain & Parsing Skill

## 1. Document Hierarchy

ISO 20022 Bank-to-Customer Statement (`camt.053`):

```text
Document (xmlns="urn:iso:std:iso:20022:tech:xsd:camt.053.001.XX")
└── BkToCstmrStmt
    ├── GrpHdr                 (MsgId, CreDtTm, MsgPgntn?, AddtlInf?)
    └── Stmt [1..*]            (A single XML file can contain MULTIPLE statements/accounts!)
        ├── Id, ElctrncSeqNb?, LglSeqNb?, CreDtTm, FrToDt?
        ├── Acct               (Id/IBAN or Id/Othr/Id, Ccy?, Nm?, Ownr?, Svcr/FinInstnId/BICFI|BIC)
        ├── Bal [1..*]         (Tp/CdOrPrtry/Cd, Amt[@Ccy], CdtDbtInd, Dt/Dt|DtTm)
        ├── TxsSummry?         (TtlNtries, TtlCdtNtries, TtlDbtNtries)
        └── Ntry [0..*]        (Statement entries)
            ├── NtryRef?, Amt[@Ccy], CdtDbtInd, RvslInd?
            ├── Sts            (BOOK | PDNG | INFO)
            ├── BookgDt?, ValDt?, AcctSvcrRef?
            ├── BkTxCd         (Domn/Cd, Fmly/Cd, SubFmlyCd, Prtry?)
            ├── AddtlNtryInf?
            └── NtryDtls [0..*]
                ├── Btch?      (MsgId?, PmtInfId?, NbOfTxs?, TtlAmt?, CdtDbtInd?)
                └── TxDtls [0..*]
                    ├── Refs?      (MsgId, AcctSvcrRef, PmtInfId, InstrId, EndToEndId, TxId, MndtId, ChqNb, UETR?)
                    ├── Amt?       (or AmtDtls/TxAmt/Amt in .02; direct Amt in .03+)
                    ├── CdtDbtInd?
                    ├── BkTxCd?
                    ├── RltdPties? (InitgPty, Dbtr, DbtrAcct, UltmtDbtr, Cdtr, CdtrAcct, UltmtCdtr)
                    ├── RltdAgts?  (DbtrAgt, CdtrAgt)
                    ├── Purp?      (Cd | Prtry)
                    ├── RmtInf?    (Ustrd[], Strd[])
                    ├── RltdDts?
                    ├── Chrgs?
                    └── AddtlTxInf?
```

## 2. Schema Version Differences (`001.02` through `001.10`)

Never hardcode a single namespace URI. Extract the version from `Document`'s `namespaceURI` (e.g., regex `/camt\.053\.001\.(\d{2})$/`), and fall back to localName-based traversal while recording a diagnostic warning if namespace is missing or unrecognized.

Key breaking differences across versions:

| Element                                          | `camt.053.001.02` (widely used in EU/NL/DE) | `camt.053.001.03` – `.07`                         | `camt.053.001.08` – `.10` (SEPA / CBPR+ modern)                        |
| ------------------------------------------------ | ------------------------------------------- | ------------------------------------------------- | ---------------------------------------------------------------------- |
| Entry Status (`Sts`)                             | Direct text `<Sts>BOOK</Sts>`               | Direct text `<Sts>BOOK</Sts>`                     | Wrapped `<Sts><Cd>BOOK</Cd></Sts>` or `<Prtry>`                        |
| BIC element name                                 | `<BIC>`                                     | `<BICFI>`                                         | `<BICFI>`                                                              |
| `TxDtls` Amount                                  | `<AmtDtls><TxAmt><Amt Ccy="EUR">`           | Direct `<Amt Ccy="EUR">` (and optional `AmtDtls`) | Direct `<Amt Ccy="EUR">` (and optional `AmtDtls`)                      |
| `RltdPties` party wrapper (`Dbtr`, `Cdtr`, etc.) | Direct `<Dbtr><Nm>...</Nm></Dbtr>`          | Direct `<Dbtr><Nm>...</Nm></Dbtr>`                | Wrapped `<Dbtr><Pty><Nm>...</Nm></Pty></Dbtr>` (also supports `<Agt>`) |
| `UETR` in `Refs`                                 | Not present                                 | Added in `.07`+                                   | Present (`<Refs><UETR>`)                                               |

Write helper extractors that cleanly handle both forms (e.g. `readStatus(ntry)` checks `Sts/Cd`, `Sts/Prtry`, then direct text of `Sts`; `readParty(parent, tag)` checks `${tag}/Pty` then `${tag}`).

## 3. Exact Decimal Money Math

**Never use JavaScript `number` (`parseFloat`) for summing, subtracting, or reconciling amounts.**

- Represent parsed amounts with a dedicated value object in `src/domain/camt053/money.ts`:
  - `raw: string` (original trimmed decimal string from XML, e.g. `"1234.50"`)
  - `currency: string` (ISO 4217 3-letter code from `@Ccy`, e.g. `"EUR"`)
  - `minorUnits: bigint` + `scale: number` (normalized to a common scale when adding amounts of the same currency; e.g. scale max of operands or fixed scale like 5 decimal places, since ISO 20022 `ActiveOrHistoricCurrencyAndAmount` allows up to 5 fractional digits)
- **Sign rules:**
  - `CdtDbtInd === 'CRDT'` -> positive (`+`)
  - `CdtDbtInd === 'DBIT'` -> negative (`-`)
  - `RvslInd === 'true'` -> indicates a reversal entry. Note carefully: in ISO 20022, a reversal of a debit is typically coded as `CRDT` with `RvslInd=true` (so its `CdtDbtInd` already reflects the account impact direction!). Display a clear "Reversal" badge; **do not blindly flip the sign** when `RvslInd=true` without verifying against the statement's closing balance.
- **Multi-currency guard:** Never sum amounts with different `currency` codes. Group totals by currency.

## 4. Balances & Reconciliation

Common `Bal/Tp/CdOrPrtry/Cd` codes:

- `OPBD` — Opening Booked (start of statement period)
- `PRCD` — Previously Closed Booked (often used instead of `OPBD` by European banks)
- `CLBD` — Closing Booked (end of statement period)
- `CLAV` — Closing Available
- `ITBD` / `ITAV` — Interim Booked / Available
- `FWAV` — Forward Available

**Reconciliation invariant:**

1. Pick opening booked balance (`OPBD`, fallback `PRCD`) and closing booked balance (`CLBD`).
2. Sum all entries where status is `BOOK` (ignore `PDNG` and `INFO` for booked reconciliation).
3. Check: `openingBooked + sum(bookedEntries) === closingBooked`.
4. Also compare against `TxsSummry` (`TtlNtries`, `TtlCdtNtries`, `TtlDbtNtries`) when present.
5. Never silently discard entries on mismatch; attach a structured `reconciliation` status (`matched` | `mismatch` | `incomplete`) with exact computed delta so the UI surfaces it transparently.

## 5. Counterparty, Remittance, and Batch Entries

- **Counterparty resolution (`TxDtls/RltdPties`):**
  - On `CRDT` (money received): primary counterparty is `Dbtr` (+ `DbtrAcct`), ultimate is `UltmtDbtr`.
  - On `DBIT` (money paid): primary counterparty is `Cdtr` (+ `CdtrAcct`), ultimate is `UltmtCdtr`.
  - Some banks omit `RltdPties` on fees/interest or only populate `AddtlNtryInf` — handle missing fields gracefully.
- **Remittance (`RmtInf`):**
  - `Ustrd` can appear **multiple times** (`0..*`) and each may be up to 140 chars; preserve array order and join cleanly for display/search.
  - `Strd` contains structured references, most importantly `CdtrRefInf/Ref` (SEPA ISO 11649 `RF...` or Dutch `+++...+++` / payment reference) and `AddtlRmtInf`.
- **Batch bookings (`Btch` + multiple `TxDtls`):**
  - One `Ntry` can represent a batch (e.g. payroll or SEPA Direct Debit collection) containing 2..N `TxDtls` children.
  - The ledger must avoid double-counting: the `Ntry` amount is the parent booked total; `TxDtls` are expandable child breakdowns under that `Ntry`.
- **Entries with zero `NtryDtls`:** Valid in CAMT.053 (e.g. bank charges, interest). Treat the `Ntry` itself as a displayable row using `AddtlNtryInf` and `BkTxCd`.

## 6. Security & Robustness

- **Parser:** Use browser/jsdom `DOMParser` (`parseFromString(xml, 'application/xml')`) and explicitly inspect for `<parsererror>` elements (handles namespaces reliably without external XXE resolution in browsers).
- **Encoding:** Respect UTF-8 BOM and XML encoding declarations when reading `File`/`ArrayBuffer` (some legacy European exports use `ISO-8859-1` / `windows-1252` declared in `<?xml version="1.0" encoding="ISO-8859-1"?>`). Peek the XML declaration bytes before decoding `ArrayBuffer` with `TextDecoder`.
- **Untrusted text:** Every XML string is untrusted; never pass parsed strings to `v-html` or dynamic code evaluation.
- **Malformed/partial data:** Collect non-fatal parser warnings (`warnings: ParseWarning[]`) alongside parsed statements rather than crashing on minor bank-specific quirks.

## 7. Test Fixtures

- Store synthetic XML fixtures in `tests/fixtures/camt053/`.
- Use only clearly synthetic IBANs (e.g., `NL91ABNA0417164300`, `DE89370400440532013000`, `BE68539007547034`) and fictional entity names (`Acme BV`, `Example Supplier GmbH`).
- Maintain fixture coverage for:
  - `camt.053.001.02` and `camt.053.001.08` (at minimum)
  - Multi-statement single XML file
  - Batch entry with multiple `TxDtls`
  - Reversal (`RvslInd=true`), pending (`PDNG`), and missing `NtryDtls`
  - Structured (`Strd/CdtrRefInf/Ref`) + multi-line `Ustrd` remittance
  - Balance reconciliation mismatch & malformed XML error reporting
