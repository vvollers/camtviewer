---
name: tailwind-v4-design
description: CSS-first Tailwind CSS v4 architecture (@theme inline, @custom-variant dark, semantic tokens), cn() primitive authoring, and DESIGN.md compliance for this Vue 3 repository. Use whenever styling components, adding tokens, or building primitives in src/components/ui/.
---

# Tailwind CSS v4 & Design System Skill

Read `DESIGN.md` and `src/assets/main.css` before creating or modifying styled components.

## 1. CSS-First Tailwind v4 Rules (No v3 Config Drift)

- **Do not create `tailwind.config.js` or `postcss.config.js`.** Tailwind v4 is wired through `@tailwindcss/vite` in `vite.config.ts` and configured entirely in `src/assets/main.css`.
- **Semantic tokens live in `src/assets/main.css`:**
  - Define light/dark values on `:root` and `.dark` CSS variables.
  - Expose Tailwind utilities via `@theme inline { --color-surface: var(--surface-base); ... }`.
  - Dark mode uses `@custom-variant dark (&:where(.dark, .dark *));` so `@vueuse/core`'s `useDark()` toggles the `.dark` class cleanly.
- **Consume semantic tokens, not raw palette steps:** Prefer `bg-surface`, `bg-surface-subtle`, `border-border`, `text-ink`, `text-ink-muted`, `text-credit`, `bg-warning-soft` over hardcoded `bg-white dark:bg-slate-900`. This guarantees automatic dark-mode consistency.

## 2. Authoring UI Primitives (`src/components/ui/`)

- Keep primitives domain-agnostic (ESLint enforces no imports from `@/domain/*`, `@/stores/*`, or `@/features/*`).
- Always merge consumer `class` overrides through `cn()` from `@/utils/cn`:

```ts
import { cn } from '@/utils/cn';
```

- Map variants via static lookup objects (never interpolate dynamic Tailwind class names like `bg-${tone}-50` — Tailwind's scanner cannot detect dynamic fragments):

```ts
const variantClasses = {
  primary: 'bg-accent text-white hover:bg-accent-hover border-transparent',
  secondary: 'bg-surface text-ink hover:bg-surface-subtle border-border-strong',
  ghost: 'bg-transparent text-ink-secondary hover:bg-surface-subtle border-transparent',
} as const;
```

- Every interactive primitive must define `default`, `hover`, `focus-visible`, `active`, and `disabled` states.
- Use `@lucide/vue` icons with consistent `stroke-width="1.75"` and `aria-hidden="true"` when decorative (or explicit `aria-label` on icon-only buttons).

## 3. Financial Table & Virtualization Styling

- Pair `@tanstack/vue-virtual` with fixed or measured row heights (`h-11` / `44px` compact rows) and `tabular-nums` on every numeric/date column.
- Use CSS Grid (`grid-cols-[...]`) or synchronized `colgroup` widths for virtualized rows so column headers and virtualized body rows stay pixel-aligned across horizontal scroll and window resize.
- Overlays (column menus, export dropdowns, detail drawers) must escape `overflow-auto` / `overflow-hidden` scroll containers via `<Teleport to="body">`, native `<dialog>`, or the Popover API.

## 4. Verification Rules

- Never rely on color alone for credit/debit/reconciliation status; pair color with `+`/`−`, text, or `@lucide/vue` icons.
- Verify light and dark contrast (≥ 4.5:1 normal text, ≥ 3:1 large text/controls) and run `pnpm test:e2e` so `@axe-core/playwright` catches WCAG AA regressions automatically.
