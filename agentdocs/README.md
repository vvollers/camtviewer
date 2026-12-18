# Agent Docs (`agentdocs/`)

Persistent working memory for human and AI contributors: architecture decisions, specifications, implementation plans, handovers, reviews, and domain research.

## Directory Layout

| Folder       | Purpose                                         | Naming Convention                              | Lifecycle                                        |
| ------------ | ----------------------------------------------- | ---------------------------------------------- | ------------------------------------------------ |
| `adr/`       | Immutable Architecture Decision Records         | `NNNN-short-kebab-title.md`                    | Accepted / Superseded (never delete; supersede)  |
| `specs/`     | Product, domain, and technical specifications   | `YYYY-MM-DD-<topic>.md` or `<feature>-spec.md` | Living until implemented, then frozen/referenced |
| `plans/`     | Step-by-step implementation plans & task slices | `YYYY-MM-DD-<feature>-plan.md`                 | Active -> Completed                              |
| `handovers/` | Session handovers between agent runs            | `YYYY-MM-DD-<topic>-handover.md`               | Snapshot at session boundary                     |
| `reviews/`   | Code, architecture, UX, and security reviews    | `YYYY-MM-DD-<scope>-review.md`                 | Snapshot with tracked findings                   |
| `research/`  | CAMT.053 schema notes, bank dialects, spikes    | `<topic>.md`                                   | Living reference                                 |

## Rules

1. **Templates first:** Copy `_template.md` in each subfolder when creating a new document.
2. **Evidence over prose:** Link concrete file paths (`src/...`), symbols, commands, and test outputs rather than summarizing from memory.
3. **No real financial data:** Never paste real IBANs, account holder names, transaction descriptions, or real bank XML into `agentdocs/`. Always use synthetic/anonymized examples.
4. **Update before closing significant work:** Write a handover when stopping mid-feature or finishing a milestone that changes invariants. Record irreversible architectural choices as an ADR.
5. **Keep docs lean:** Delete obsolete scratch notes; mark superseded ADRs with a `Superseded by` link.
