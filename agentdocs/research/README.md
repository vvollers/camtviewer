# Research Notes

Use this folder for domain research that informs specs and parser implementation without cluttering code comments:

- ISO 20022 `camt.053.001.02` through `camt.053.001.10` schema differences
- Bank-specific dialect quirks (Dutch banks: ING, Rabobank, ABN AMRO; German/DK; SEPA structured vs unstructured remittance info; batch booking `Btch` / `TxDtls`)
- Performance benchmarks for large statement files (10k–100k entries) in Web Workers

Reminder: **never** place real customer statements, IBANs, or PII in research notes.
