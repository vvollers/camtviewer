---
name: vue3-architecture
description: Vue 3 Composition API, strict TypeScript, Pinia, Tailwind CSS v4, reactivity performance for large financial datasets, Web Workers, and Vitest/Playwright patterns for this repository. Use when building or refactoring Vue components, stores, workers, or tests.
---

# Vue 3 & TypeScript Architecture Skill

## 1. Module Boundaries

Enforce a strict one-way dependency graph:

```text
src/domain/camt053/   (Pure TS: types, parser, money, reconciliation — ZERO Vue/Pinia imports)
        │
src/utils/            (Pure TS: formatters, IBAN display, CSV/JSON export, date helpers)
        │
src/workers/          (Web Worker wrapper around domain parser)
        │
src/stores/           (Pinia setup stores managing loaded files, statements, filters, selection)
        │
src/composables/      (Reusable stateful Vue hooks: keyboard nav, clipboard, worker client)
        │
src/components/ui/    (Domain-agnostic Tailwind primitives: Button, Badge, Drawer, Input)
        │
src/features/         (Cohesive feature views & components: upload/, statement/, ledger/, details/)
```

- Prefer flat, readable vertical slices under `src/features/<feature>/`.
- Colocate unit/component tests beside the source (`foo.spec.ts` next to `foo.ts` / `Foo.vue`) so agents find and update tests in one jump.

## 2. Vue 3 Component Conventions

- Always use `<script setup lang="ts">`.
- Use type-based macros only:
  - `const props = defineProps<{ ... }>()` (use reactive props destructuring with defaults where clean)
  - `const emit = defineEmits<{ select: [entryId: string] }>()`
  - `const model = defineModel<string>({ default: '' })`
- Keep `<template>` declarative and shallow; move non-trivial derivations into `computed()` or pure functions in `src/domain/` or `src/utils/`.
- Prefer semantic HTML elements (`<button>`, `<table>`, `<dialog>`, `<main>`, `<nav>`, `<aside>`) over `<div>` click handlers.

## 3. Performance & Reactivity Rules (Critical for Large Statements)

Bank statement exports can contain 10,000–100,000+ entries. Vue's deep `reactive()` Proxy wrapping causes severe memory overhead and UI freezes on large trees.

- **Use `shallowRef` for parsed statement documents and entry arrays.** Parsed `CamtStatement` objects are immutable once produced by the worker; replace the reference on load/remove rather than mutating nested entries.
- **Avoid per-row watchers or heavy `computed` chains inside repeated row components.** Precompute normalized search strings (`searchText` lowercase concatenation of counterparty, IBAN, reference, remittance) once in the worker during parsing.
- **Virtualize large tables** once row counts exceed a few hundred rows (windowing visible rows keeps DOM node count constant).
- **Parse off-thread:** Run XML decoding + DOM parsing + normalization inside a dedicated Vite module worker (`new Worker(new URL('../workers/camtParser.worker.ts', import.meta.url), { type: 'module' })`) so drag-and-drop stays responsive and progress/errors surface cleanly.

## 4. Pinia Patterns

- Use **Setup Store** syntax (`defineStore('statements', () => { ... })`) for full TypeScript inference.
- Keep stores thin: hold reactive state (`shallowRef` for parsed documents, `ref` for active filters/selected IDs) and delegate domain calculations (reconciliation, filtering, aggregation) to pure functions in `src/domain/` so they are trivially testable without Pinia setup.
- Never persist raw bank statement contents to `localStorage` or `sessionStorage` silently (privacy invariant).

## 5. Tailwind CSS v4 Patterns

- Design tokens live in `src/assets/main.css` via `@theme { ... }` (semantic surfaces, borders, text hierarchy, credit/debit/warning accents, monospace font stack).
- Build small, predictable UI primitives in `src/components/ui/` rather than repeating 15-class utility strings across features.
- Never construct dynamic Tailwind class names via string concatenation (`bg-${color}-500` fails purging); map variants through static record lookups.
- Include `tabular-nums` utility on all numeric/monetary cells and dates.

## 6. Testing Strategy

- **Domain & utils (`*.spec.ts`):** Pure Vitest tests, sub-second execution, covering real-world ISO 20022 edge cases using `tests/fixtures/camt053/`.
- **Components (`*.spec.ts`):** `@vue/test-utils` testing observable behavior (rendered text, emitted events, keyboard interactions, accessible roles/states). Never assert on internal component state or Tailwind class lists.
- **E2E (`tests/e2e/*.spec.ts`):** Playwright tests verifying end-to-end user flows (file upload, statement overview, filtering, inspecting transaction details, clearing session).
- **Vitest environment:** Configured with `jsdom` so `DOMParser` supports XML namespaces (`getElementsByTagNameNS` / `namespaceURI`) identically to real browsers.
