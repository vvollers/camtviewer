# CAMT.053 Test Fixtures

Place **synthetic, anonymized** ISO 20022 `camt.053.001.xx` XML fixtures here for unit and E2E tests.

## Fixture Index

| File                                  | Schema            | Scenarios Covered                                                                                                                                                                      |
| ------------------------------------- | ----------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `camt053-v02-basic.xml`               | `camt.053.001.02` | EUR `OPBD`/`CLBD` reconciled, `TxsSummry`, `<BIC>`, `<AmtDtls>`, `Strd/CdtrRefInf/Ref`, multi-line `Ustrd`                                                                             |
| `camt053-v08-modern.xml`              | `camt.053.001.08` | Wrapped `<Sts><Cd>`, wrapped `<Cdtr><Pty>`/`<Dbtr><Pty>`, `<BICFI>`, `<UETR>`, reversal (`RvslInd=true`), fee without `NtryDtls`, pending (`PDNG`) excluded from `CLBD` (`CLAV` delta) |
| `camt053-v08-batch.xml`               | `camt.053.001.08` | Batch booking (`<Btch>`) with 3 child `<TxDtls>` summing to parent `<Ntry>` (no double counting)                                                                                       |
| `camt053-v02-multi-stmt-mismatch.xml` | `camt.053.001.02` | Multi-`<Stmt>` single XML file: USD `Othr/Id` + `PRCD` reconciled, EUR intentional `-10.00` balance mismatch                                                                           |

## Rules

- **Never** commit real bank statements, real IBANs, real account holder names, or personal transaction descriptions.
- Use standard synthetic IBANs (`NL91ABNA0417164300`, `DE89370400440532013000`, `BE68539007547034`) and clearly fictional entity names (`Acme BV`, `Example Supplier NV`).
- Keep local manual test files in `local-samples/` (gitignored).
