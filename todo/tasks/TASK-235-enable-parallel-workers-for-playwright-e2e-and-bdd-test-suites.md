# [TASK-235] Enable parallel workers for Playwright E2E and BDD test suites

- **Status**: `[ ] TODO`
- **Priority**: `P3 (Low)`
- **Target Milestone**: `post-opensource`
- **Component / Package**: Test Runner (`playwright.config.ts`, `playwright.bdd.config.ts`)
- **Type**: `Performance`
- **Related Tasks**: None
- **Assignee**: Unassigned
- **Created At**: 2026-12-13T11:40:42.008Z
- **Updated**: 2026-12-22

---

## 1. Objective

Playwright E2E and BDD test suites currently run strictly single-threaded (`fullyParallel: false`, `workers: 1`) in `playwright.config.ts` and `playwright.bdd.config.ts`. Most E2E specs (`tests/e2e/accessibility.spec.ts`, `tests/e2e/showcase_ui.spec.ts`) and BDD scenarios are read-only against the showcase preview server and execute in isolated browser contexts, so running them serially makes full verification unnecessarily slow. Before enabling parallel workers, we should benchmark baselines and verify that concurrent browser contexts do not contend on the single `nuxt preview` server (`networkidle` timing) or share mutable state.

---

## 2. Scope & Requirements

- playwright.config.ts
- playwright.bdd.config.ts
- tests/e2e/
- tests/bdd/

---

## 3. Notes

Context from initial investigation (2026-12-13) to evaluate further when revisiting:
- Vitest (`npm run ai:test`) already runs parallel workers by default: 498 files / 3613 tests completed in 164.71s wall time (transform 55.56s, setup 523.70s, import 52.54s, tests 788.08s, environment 285.02s). The primary Vitest bottleneck is global `happy-dom` + `tests/setup.ts` (which eagerly imports 30 `.vue` components and `@katlux/providers`) running per isolated file. Consider a separate future task to split `vitest.config.ts` into `test.projects` (`node` vs `happy-dom`) and trim `tests/setup.ts`.
- `scripts/ai-check.mjs` runs 13 `vue-tsc`/`tsc`/`eslint` checks sequentially in a `for...of` loop and could also be split into a separate concurrency task if typecheck speed becomes a bottleneck.

---

## 4. Acceptance Criteria

- [ ] Benchmark baseline `npm run test:e2e` and `npm run test:bdd` durations before modifying configs
- [ ] Enable `fullyParallel: true` and bounded parallel `workers` (e.g. `process.env.CI ? 2 : 4` or `50%`) in `playwright.config.ts` and `playwright.bdd.config.ts`
- [ ] Audit all Playwright E2E and BDD specs/steps for shared-state or `nuxt preview` server contention under parallel workers, marking any truly stateful suites serial if needed
- [ ] Verify `npm run ai:test:e2e`, `npm run ai:test:bdd`, and `npm run ai:check` pass reliably without flakiness across repeated runs and record before/after timings
