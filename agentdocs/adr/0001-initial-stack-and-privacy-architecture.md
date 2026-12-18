# ADR-0001: Client-Only Vue 3 SPA, Toolchain, and Privacy-First Architecture

- **Status:** Accepted
- **Date:** 2026-12-18
- **Owners:** User + Initial Setup Agent

## Context

CAMT.053 (`camt.053.001.xx`) files contain sensitive personal and corporate banking data (IBANs, balances, counterparties, remittance references). We are establishing the repository foundation before feature planning and implementation.

## Decision

1. **Client-only SPA architecture:** Build with **Vue 3 + TypeScript + Vite** running entirely in the browser. All CAMT.053 XML parsing and statement inspection executes locally (using a Web Worker for large files). Zero bank data is ever transmitted over the network.
2. **Styling:** Use **Tailwind CSS v4** directly (`@tailwindcss/vite`) without a heavy third-party component framework. Build minimal, accessible, source-owned primitives under `src/components/ui/` as needed.
3. **State management:** Use **Pinia** for application state, keeping `src/domain/camt053/` strictly pure TypeScript (framework-agnostic, no Vue imports).
4. **Package manager & quality gates:**
   - Package manager: **pnpm**
   - Type checking: **`vue-tsc --noEmit`** with strict TypeScript settings
   - Linting & formatting: **ESLint** (flat config with `eslint-plugin-vue` + `@vue/eslint-config-typescript`) and **Prettier**
   - Testing: **Vitest** (`jsdom` environment for spec-compliant `DOMParser` XML namespace support) + `@vue/test-utils` for unit/component tests; **Playwright** for E2E and visual verification
5. **Agentic workflow:** Maintain `AGENTS.md` as the root instruction contract, `agentdocs/` for durable designs/ADRs/plans/handovers/reviews, and `.agents/skills/` for domain and architecture skills.

## Alternatives Considered

| Option                                           | Pros                            | Cons                                                     | Why Rejected                                                              |
| ------------------------------------------------ | ------------------------------- | -------------------------------------------------------- | ------------------------------------------------------------------------- |
| Full-stack (Nuxt / API backend)                  | Server storage, multi-user sync | Privacy & compliance risk for bank files, infra overhead | Unnecessary; local-only processing is safer and simpler                   |
| Tailwind + component kit (PrimeVue / shadcn-vue) | Prebuilt widgets                | Extra dependency surface and styling indirection         | User chose Tailwind-only for minimal, direct control                      |
| `happy-dom` in Vitest                            | Slightly faster startup         | Incomplete XML namespace handling in `DOMParser`         | `jsdom` gives reliable `application/xml` + namespace parsing for CAMT.053 |

## Consequences

- **Positive:** Maximum data privacy; fast deterministic unit tests on pure TS domain code; zero backend deployment complexity.
- **Negative / Tradeoffs:** Complex widgets (virtualized tables, popovers, dialogs) must be built intentionally or added deliberately via a future ADR; browser memory bounds very large statement archives (mitigated with Web Workers and streaming/chunked UI rendering).
- **Invariants:**
  - `src/domain/` MUST remain free of Vue, Pinia, and UI imports.
  - No telemetry, analytics, or external network requests carrying statement content.
  - Real bank files must never be committed to git; tests use synthetic fixtures in `tests/fixtures/camt053/`.
