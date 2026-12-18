---
name: agent-workflow
description: Conventions, templates, and lifecycle rules for planning, designing, documenting, reviewing, and handing over work in agentdocs/. Use before creating specs, ADRs, implementation plans, handovers, or review reports.
---

# Agentic Workflow & `agentdocs/` Skill

## 1. Document Types & When to Create Them

| Situation                                                             | Required Artifact                  | Location                                             |
| --------------------------------------------------------------------- | ---------------------------------- | ---------------------------------------------------- |
| New feature, parser capability, or UX redesign                        | Spec + Implementation Plan         | `agentdocs/specs/` + `agentdocs/plans/`              |
| Choice of library, state pattern, storage model, or breaking contract | Architecture Decision Record       | `agentdocs/adr/NNNN-<slug>.md`                       |
| Exploring ISO 20022 versions, bank dialects, or performance spikes    | Research Note                      | `agentdocs/research/<topic>.md`                      |
| Pausing mid-feature or finishing a major milestone                    | Session Handover                   | `agentdocs/handovers/YYYY-MM-DD-<topic>-handover.md` |
| Auditing parser correctness, security, accessibility, or PR quality   | Review Report                      | `agentdocs/reviews/YYYY-MM-DD-<scope>-review.md`     |
| Small isolated bugfix, typo, or single-file tweak                     | None (go straight to code + tests) | —                                                    |

## 2. Standard Feature Delivery Loop

1. **Read context first:** Check `AGENTS.md`, relevant `.agents/skills/*/SKILL.md`, and recent files in `agentdocs/adr/` and `agentdocs/handovers/`.
2. **Research (if unknown):** Inspect bank schema details or spike unknowns; record lasting findings in `agentdocs/research/`.
3. **Specify:** Create a concise spec from `agentdocs/specs/_template.md` defining exact data contracts, edge cases, and acceptance criteria.
4. **Decide:** If introducing an irreversible boundary or new dependency, record an ADR (`agentdocs/adr/NNNN-...md`) and confirm major tradeoffs with the user.
5. **Plan:** Break implementation into vertical, verifiable slices in `agentdocs/plans/` listing exact target files and verification commands.
6. **Implement & verify:** Write code + unit/E2E tests in clean increments; run `pnpm check`, `pnpm test:unit`, `pnpm build`, and (when UI changes) `pnpm test:e2e`.
7. **Review / Handover:** For non-trivial milestones or session stops, write a concise review or handover with exact observed verification results and the concrete next step.

## 3. Quality Bar for `agentdocs/` Files

- **Start from `_template.md`** in the target subfolder so every file has consistent metadata (`Status`, `Date`, related links).
- **Concrete over vague:** Cite exact file paths (`src/domain/camt053/parser.ts`), symbol names, XML element paths (`Stmt/Ntry/NtryDtls/TxDtls`), and commands.
- **No duplication of code:** Link to source files instead of pasting whole modules into docs.
- **Zero sensitive data:** Never paste real bank XML, IBANs, or personal transactions into any `agentdocs/` file.
- **Keep status current:** Flip `Draft -> Approved -> Implemented` or `In Progress -> Completed` when work finishes; mark superseded ADRs explicitly instead of deleting them.

## 4. Git Hygiene

- Keep commits small, single-purpose, and green (`pnpm check` + `pnpm test:unit` passing).
- Use clear imperative commit subjects (e.g. `feat(parser): support camt.053.001.08 wrapped party elements`, `fix(money): preserve 5-decimal scale during reconciliation`).
- Never commit untracked local XML dumps (`local-samples/` is gitignored) or Playwright report artifacts.
