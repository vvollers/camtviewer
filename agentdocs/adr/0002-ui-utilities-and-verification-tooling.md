# ADR-0002: UI Utility Libraries, Design System, MCP Docs, and Verification Tooling

- **Status:** Accepted
- **Date:** 2026-12-18
- **Owners:** User + Setup Agent

## Context

Following ADR-0001 (Vue 3 + TypeScript + Tailwind CSS v4 without a heavy component framework), we need lightweight, high-leverage helpers for icons, accessible class merging, browser composables, large-table virtualization, coverage/a11y verification, and up-to-date framework documentation for AI agents.

## Decision

1. **Design system & tokens:** Maintain `DESIGN.md` (Operate mode) as the visual contract backed by light/dark semantic CSS variables and `@theme inline` tokens in `src/assets/main.css`.
2. **Lightweight UI helpers (runtime):**
   - `@lucide/vue` (official replacement for deprecated `lucide-vue-next`) for consistent stroke icons.
   - `clsx` + `tailwind-merge` via `src/utils/cn.ts` for clean Tailwind class composition in `src/components/ui/`.
   - `@vueuse/core` for tested browser composables (`useDropZone`, `useClipboard`, `useMagicKeys`, `useDebounceFn`, `useDark`).
   - `@tanstack/vue-virtual` for headless row virtualization on large CAMT.053 statements (10k–100k+ entries).
3. **Dev, testing & verification tooling (devDependencies):**
   - `@vitest/coverage-v8` (`pnpm test:coverage`) to verify parser branch coverage.
   - `@axe-core/playwright` to run automated WCAG AA accessibility audits inside Playwright E2E tests.
   - `vite-plugin-vue-devtools` (v8, Vite 8 compatible; enabled only in dev mode outside Vitest).
   - Synthetic CAMT.053 XML fixture pack in `tests/fixtures/camt053/` covering `001.02`, `001.08`, batches, reversals, pending entries, multi-statement files, and balance mismatches.
4. **Agentic documentation & skills:**
   - Configure **Context7 MCP** (`https://mcp.context7.com/mcp`) in `.mcp.json` for version-accurate Vue 3 / Vite 8 / Tailwind v4 / Pinia 4 / Vitest 5 / Playwright docs.
   - Add project-local skills `tailwind-v4-design` and `camt053-bank-dialects` under `.agents/skills/`.

## Alternatives Considered

| Option                | Pros                               | Cons                                                    | Why Rejected                                                                                        |
| --------------------- | ---------------------------------- | ------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| `lucide-vue-next`     | Familiar package name              | Officially deprecated in favor of `@lucide/vue`         | Installed `@lucide/vue` directly                                                                    |
| `vite-plugin-vue-mcp` | Exposes Vue component tree via MCP | Peer dependency caps at Vite 6 (`vite@8.4.4` installed) | Incompatible with Vite 8; `vite-plugin-vue-devtools` v8 + Playwright/browser tools cover inspection |

## Consequences

- **Positive:** Preserves Tailwind-only ownership while eliminating boilerplate for icons, virtual scrolling, clipboard/dropzone composables, and WCAG AA enforcement.
- **Negative / Tradeoffs:** Adds 5 small runtime dependencies (`@lucide/vue`, `clsx`, `tailwind-merge`, `@vueuse/core`, `@tanstack/vue-virtual`) that are all tree-shakeable and framework-idiomatic.
- **Invariants:**
  - All UI components consume semantic tokens from `DESIGN.md` / `src/assets/main.css` rather than raw palette classes.
  - E2E specs retain `@axe-core/playwright` WCAG AA assertions on primary surfaces.
