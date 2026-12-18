# AGENTS.md — CAMT.053 Bank Statement Viewer

Operating contract for AI coding agents and human contributors working in this repository.

## 1. Project Overview

A privacy-first, client-only **Vue 3 + TypeScript** web application for inspecting, searching, reconciling, and analyzing ISO 20022 **CAMT.053** (`camt.053.001.xx`) bank statement XML files.

- **Privacy invariant:** All XML parsing and data processing runs **100% locally in the browser** (native `DOMParser` + `XMLSerializer`, memory-only by default, with explicit opt-in IndexedDB persistence and atomic wipe; see ADR-0004). Never send bank statement data, IBANs, balances, or transaction details to any external server, telemetry endpoint, or third-party service.
- **Data hygiene invariant:** **Never** commit real bank statements or PII to git, fixtures, or `agentdocs/`. Local manual test files belong in `local-samples/` (gitignored). Automated tests use synthetic, anonymized XML fixtures in `tests/fixtures/camt053/`.

## 2. Tech Stack

- **App:** Vue 3 (`<script setup lang="ts">`), TypeScript (strict), Vite, Pinia, `@vueuse/core`, **AG Grid Enterprise** (`ag-grid-vue3` + `ag-grid-enterprise`) & **AG Charts Enterprise** (`ag-charts-enterprise`) (see ADR-0003)
- **Styling & Design:** Tailwind CSS v4 (`@tailwindcss/vite`), semantic tokens in `src/assets/main.css`, design contract in `DESIGN.md`, icons via `@lucide/vue`, class merging via `src/utils/cn.ts`, source-owned primitives in `src/components/ui/`
- **Package Manager:** `pnpm` (do not mix `npm` or `bun` lockfiles)
- **Quality & DX:** `vue-tsc`, ESLint (flat config + Vue + TS), Prettier, `vite-plugin-vue-devtools`, Context7 MCP (`.mcp.json`)
- **Testing:** Vitest (`jsdom` environment for spec-compliant XML `DOMParser`, v8 coverage) + `@vue/test-utils`; Playwright + `@axe-core/playwright` for E2E & WCAG AA verification

## 3. Repository Layout

```text
.
├── AGENTS.md                 # This operating contract
├── DESIGN.md                 # Visual design system & semantic token contract
├── .mcp.json                 # MCP server configuration (Context7 live docs)
├── .agents/skills/           # Project-local agent skills (read before domain work)
├── agentdocs/                # Durable designs, ADRs, specs, plans, handovers, reviews
│   ├── adr/                  # Immutable Architecture Decision Records
│   ├── specs/                # Feature & domain specifications
│   ├── plans/                # Implementation plans & task breakdowns
│   ├── handovers/            # Session handover snapshots
│   ├── reviews/              # Code, security, and UX review reports
│   └── research/             # ISO 20022 schema & bank-dialect notes
├── src/
│   ├── assets/               # Global CSS & Tailwind v4 @theme tokens
│   ├── components/ui/        # Reusable, domain-agnostic Tailwind primitives
│   ├── composables/          # Shared Vue composables
│   ├── domain/camt053/       # Pure TypeScript CAMT.053 parser, model, money math (NO Vue imports)
│   ├── features/             # Vertical feature slices (upload, statement, ledger, details, export)
│   ├── stores/               # Pinia stores
│   ├── utils/                # Pure formatting/validation utilities (dates, IBAN, currency)
│   └── workers/              # Web Workers for off-main-thread XML parsing
└── tests/
    ├── e2e/                  # Playwright end-to-end specs
    └── fixtures/camt053/     # Synthetic, anonymized CAMT.053 XML test fixtures
```

## 4. Commands

| Task                                    | Command                |
| --------------------------------------- | ---------------------- |
| Dev server                              | `pnpm dev`             |
| Typecheck                               | `pnpm typecheck`       |
| Lint                                    | `pnpm lint`            |
| Lint (auto-fix)                         | `pnpm lint:fix`        |
| Format check                            | `pnpm format:check`    |
| Format write                            | `pnpm format`          |
| Static gate (typecheck + lint + format) | `pnpm check`           |
| Unit & component tests                  | `pnpm test:unit`       |
| Unit tests (watch)                      | `pnpm test:unit:watch` |
| Unit test coverage (v8)                 | `pnpm test:coverage`   |
| Production build                        | `pnpm build`           |
| E2E + axe-core a11y tests               | `pnpm test:e2e`        |

## 5. Project-Local Skills

Read the relevant skill before designing or editing code in its area:

| Skill                   | Path                                            | When to Read                                                                         |
| ----------------------- | ----------------------------------------------- | ------------------------------------------------------------------------------------ |
| `camt053-domain`        | `.agents/skills/camt053-domain/SKILL.md`        | XML parsing, ISO 20022 schemas, money math, balance reconciliation, fixtures         |
| `camt053-bank-dialects` | `.agents/skills/camt053-bank-dialects/SKILL.md` | European bank quirks (NL/DE banks, `PRCD`, ISO-8859-1, `NOTPROVIDED`, pagination)    |
| `vue3-architecture`     | `.agents/skills/vue3-architecture/SKILL.md`     | Vue components, Pinia stores, reactivity/performance, Web Workers, Vitest/Playwright |
| `tailwind-v4-design`    | `.agents/skills/tailwind-v4-design/SKILL.md`    | Tailwind v4 `@theme` tokens, dark mode, `cn()`, source-owned primitives, `DESIGN.md` |
| `financial-ui`          | `.agents/skills/financial-ui/SKILL.md`          | Statement layout, ledger tables, amounts, keyboard nav, accessibility, privacy UX    |
| `agent-workflow`        | `.agents/skills/agent-workflow/SKILL.md`        | Writing specs, ADRs, plans, handovers, or reviews in `agentdocs/`                    |

## 6. Architectural Boundaries & Non-Negotiable Invariants

1. **Strict layer direction:**
   `domain/camt053` -> `utils` -> `workers` -> `stores` -> `composables` -> `components/ui` -> `features` -> `App.vue`
   - `src/domain/` MUST have **zero** imports from `vue`, `pinia`, `ag-grid*`, `ag-charts*`, or UI layers.
   - `src/components/ui/` MUST remain domain-agnostic (no CAMT.053 types).
2. **Exact money arithmetic:** Never use IEEE-754 floating-point `number` math for currency totals, diffs, or reconciliation. Store exact decimal strings and/or scaled `bigint` minor units paired with ISO 4217 currency code.
3. **CAMT.053 correctness:**
   - Detect schema version dynamically from XML namespace (`camt.053.001.02` through `camt.053.001.10`); never hardcode a single version.
   - Derive sign from `CdtDbtInd` (`CRDT`/`DBIT`) and account for `RvslInd`; never trust raw sign characters alone.
   - Only `BOOK` entries contribute to booked balance reconciliation (`OPBD`/`PRCD` + net booked entries = `CLBD`); surface mismatches explicitly as warnings.
4. **Reactivity & large-file performance:** Never wrap large parsed statement arrays (10k+ entries) in deep Vue `reactive()` proxies. Store parsed immutable statements in `shallowRef` (or `Object.freeze` + `shallowRef`), parse via native `DOMParser` yielding between files (ADR-0004), and let AG Grid Enterprise virtualize ledger rows.
5. **XSS safety:** Bank XML fields (`Ustrd`, `Nm`, `AddtlNtryInf`, etc.) are untrusted external input. Always render via Vue text interpolation (`{{ ... }}`), never `v-html` or raw DOM injection.
6. **No unrequested dependencies:** Keep runtime dependencies lean. Adding any major library (table engine, chart lib, router, XML parser) requires explicit user agreement and an ADR in `agentdocs/adr/`.

## 7. Agentic Documentation Workflow (`agentdocs/`)

- **Before non-trivial features:** Check `agentdocs/adr/` and `agentdocs/specs/` first. Draft a spec in `agentdocs/specs/` and a plan in `agentdocs/plans/` before writing large feature code.
- **Irreversible decisions:** Record in `agentdocs/adr/NNNN-<title>.md` using `_template.md`. Never edit accepted ADRs to rewrite history; add a new ADR that supersedes the old one.
- **Session handovers:** When ending a multi-step session or pausing mid-feature, write a handover in `agentdocs/handovers/` documenting exact state, verification results, and the concrete next step.
- **Reviews:** Save structured code/security/UX review findings in `agentdocs/reviews/`.
- **Small fixes:** Do not create ceremony docs for one-file bugfixes or copy edits.

## 8. Verification Contract

Before concluding any code change:

- Run `pnpm check` (`typecheck` + `lint` + `format:check`).
- Run `pnpm test:unit` (or the relevant spec files during iteration, then full unit suite before completion).
- For build/config changes, run `pnpm build`.
- For UI/flow changes, verify visually or run `pnpm test:e2e`.
- Report exact commands run and their observed results. Never claim tests pass without running them after the final edit.
