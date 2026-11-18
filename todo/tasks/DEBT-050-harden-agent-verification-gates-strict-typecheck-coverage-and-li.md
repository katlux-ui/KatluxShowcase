# [DEBT-050] Harden Agent Verification Gates, Strict Typecheck Coverage, and Lint/Test CI Parity in rules.md and ai-check.mjs

- **Status**: `[ ] TODO`
- **Priority**: `P1 (High)`
- **Target Milestone**: `v0.4.0-alpha`
- **Component / Package**: `.agents/rules/rules.md`, `scripts/ai-check.mjs`, `tsconfig.json`, `package.json`
- **Type**: `Architecture / Tooling`
- **Assignee**: Unassigned

---

## 1. Objective

Re-evaluation of M1 (`.agents/rules/rules.md:35-61`, `scripts/ai-check.mjs:22-57`) confirmed that while `DEBT-039` fixed `scripts/ai-check.mjs` error-count truncation (`totalErrors` vs first 15 displayed) and expanded `ai:check` beyond root-only `vue-tsc`, several verification gaps still allow false-positive task closures:

1. **Non-Strict Root Typecheck & Missing `@katlux/toolkit` Strict Typecheck**:
   - Root `tsconfig.json` still omits `"strict": true`, and neither `scripts/ai-check.mjs` nor `package.json` (`typecheck:all`) runs `vue-tsc -p packages/katlux-toolkit/tsconfig.json` (which extends `.nuxt/tsconfig.json` with strict mode).
   - `scripts/ai-check.mjs` runs `vue-tsc --noEmit -p apps/showcase/tsconfig.json` without ensuring `npx nuxi prepare apps/showcase` has generated fresh `.nuxt` types.
2. **Missing Lint Check in `ai:check` and `verify`**:
   - CI (`.github/workflows/ci.yml`) runs `npm run lint`, and `README.md:86,95` documents `npm run ai:check` as running "Fast monorepo typechecks & lint checks", but `scripts/ai-check.mjs`, `npm run verify`, and `npm run verify:full` never run ESLint.
3. **Permissive Closure Rules in `.agents/rules/rules.md`**:
   - `.agents/rules/rules.md:48-50` and `:72-75` still allow marking a task `[x] CLOSED` after running only a single targeted test file (`npm run ai:test -- <spec>`) plus `npm run ai:check`.
   - Line 73 still forbids unfiltered test runs, and line 75 still imposes a blanket prohibition on running Playwright E2E or BDD tests unless explicitly requested by the user, allowing cross-package unit test regressions and E2E/BDD breakage to slip into closed tasks.

---

## 2. Scope & Requirements

- 1. Add strict typechecking coverage across root and `@katlux/toolkit` in `tsconfig.json`, `package.json` (`typecheck:all`), and `scripts/ai-check.mjs`, including automatic `nuxi prepare` guards when `.nuxt/tsconfig.json` is absent.
- 2. Add ESLint execution to `scripts/ai-check.mjs` and `package.json` (`verify` / `verify:full`) for full CI parity.
- 3. Revise `.agents/rules/rules.md` so targeted test filters are restricted to incremental edit loops, while task closure strictly requires full `npm run ai:test`, full `npm run ai:check`, affected E2E/BDD specs (`npm run ai:test:e2e` / `npm run ai:test:bdd`), and archive cross-auditing via `katlux_workflow_inspect`.

---

## 3. Acceptance Criteria

- [ ] Enable `"strict": true` in root `tsconfig.json` (or add a dedicated `@katlux/toolkit` strict typecheck step `vue-tsc --noEmit -p packages/katlux-toolkit/tsconfig.json` after `nuxi prepare`) and ensure `scripts/ai-check.mjs` and `npm run typecheck:all` automatically run `nuxi prepare` when `.nuxt/tsconfig.json` is missing in `packages/katlux-toolkit` or `apps/showcase`.
- [ ] Integrate ESLint verification (`npm run lint`) into `scripts/ai-check.mjs` (or as a default phase in `npm run ai:check` and `npm run verify` / `npm run verify:full`) so `ai:check` matches CI's lint + typecheck gates and matches `README.md`'s documented behavior.
- [ ] Update `.agents/rules/rules.md` ("True Verification Gates" and "AI-Condensed Testing & Diagnostics") so that closing any task requires running the full unit test suite (`npm run ai:test` without filters, not just a single targeted spec), running `npm run ai:check` (all strict typechecks + lint), and running affected Playwright E2E/BDD specs (`npm run ai:test:e2e`, `npm run ai:test:bdd`) whenever UI components, showcase pages, or user-visible flows are modified.
- [ ] Update `.agents/rules/rules.md` archive policy to explicitly require cross-checking related archived tasks via `katlux_workflow_inspect({ action: "get" | "archive" })` when touching previously remediated areas so prior regressions and unmet closure criteria are audited rather than ignored.
