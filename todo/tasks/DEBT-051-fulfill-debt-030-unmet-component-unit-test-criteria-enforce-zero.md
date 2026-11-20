# [DEBT-051] Fulfill DEBT-030 Unmet Component Unit Test Criteria: Enforce Zero Console Warnings, Expand Keyboard Navigation Specs & Gate audit-test-coverage.mjs on V8 Metrics

- **Status**: `[x] CLOSED`
- **Priority**: `P1 (High)`
- **Target Milestone**: `v0.4.0-alpha`
- **Component / Package**: `tests/toolkit/**`, `tests/setup.ts`, `scripts/audit-test-coverage.mjs`
- **Type**: `Testing`
- **Related Tasks**: DEBT-048
- **Assignee**: Unassigned
- **Updated**: 2026-11-20
- **Closed At**: 2026-11-20T18:30:54.609Z

---

## 1. Objective

Re-evaluation of M5 (`DEBT-030`, `scripts/audit-test-coverage.mjs:56-80`, `vitest.config.ts:21-38`) confirmed that while `DEBT-040` installed `@vitest/coverage-v8` and `DEBT-048` tracks raising global V8 branch coverage to >= 80%, the core acceptance criteria of `DEBT-030` remain unmet in the test suite:

1. **"Zero Console Warnings" Claimed in Test Titles Without Any Assertion (`tests/toolkit/*.unit.test.ts`, `tests/setup.ts`)**:
   - Component unit tests in `tests/toolkit/` (such as `KAlert.unit.test.ts` and `KButton.unit.test.ts`) include test titles like `it('mounts with default props and zero warnings')`, yet none of the 31 component unit test files monitor `console.warn`, `console.error`, or Vue's `warnHandler`, and `tests/setup.ts` has no warning spy or failure hook. One test file explicitly silences warnings.
2. **Missing Keyboard Navigation Unit Tests Across Interactive Components (`tests/toolkit/*.unit.test.ts`)**:
   - `DEBT-030` Acceptance Criterion 2 required testing keyboard navigation (`Enter`, `Space`, `Escape`, Arrow navigation) and WAI-ARIA roles across all scaffolded component unit tests, but only 6 unit test files in `tests/toolkit/` dispatch keyboard events (`keydown` / `keyup`).
3. **`scripts/audit-test-coverage.mjs` Still Computes Coverage Percentage and `--fail-under` from Filename Matching (`scripts/audit-test-coverage.mjs:56-123, 179-182`)**:
   - Even after `DEBT-040` added an optional `--v8` flag to print `coverage/coverage-summary.json`, `scripts/audit-test-coverage.mjs` still computes `coveragePercent = (testedCount / totalComponents) * 100` based purely on whether a file named `K<Component>.*` exists in `tests/toolkit/`, and evaluates `--fail-under=<N>` against that filename-match percentage instead of real V8 execution coverage.

---

## 2. Scope & Requirements

- 1. Add automatic `console.warn` / Vue `warnHandler` tracking in `tests/setup.ts` (with explicit opt-in helper only for negative tests that intentionally trigger and assert warnings) and verify all 31+ component unit test files in `tests/toolkit/` emit zero warnings.
- 2. Add keyboard interaction (`keydown` for `Enter`, `Space`, `Escape`, `Arrow*`, `Home`, `End`, `Tab`) and WAI-ARIA state assertions across all interactive component unit tests in `tests/toolkit/`.
- 3. Refactor `scripts/audit-test-coverage.mjs` so `--fail-under` and primary coverage metrics enforce V8 execution coverage (`statements`, `branches`, `functions`, `lines`) alongside component spec presence.

---

## 3. Acceptance Criteria

- [x] Enforce zero unexpected console/Vue warnings (`console.warn`, `console.error`, and Vue `config.global.config.warnHandler`) across all component unit tests in `tests/toolkit/` (via a shared hook in `tests/setup.ts` or per-suite assertions), and remove any test-side warning suppression that hides real component warnings.
- [x] Add dedicated keyboard navigation unit tests (`Enter`, `Space`, `Escape`, `Tab`, `ArrowUp`, `ArrowDown`, `ArrowLeft`, `ArrowRight`, `Home`, `End`) and WAI-ARIA role/attribute assertions (`role`, `aria-expanded`, `aria-selected`, `aria-activedescendant`, `aria-modal`, `aria-invalid`, `aria-disabled`) across all interactive component unit specs in `tests/toolkit/` (expanding keyboard test coverage from 6 files to all interactive `K*` components).
- [x] Update `scripts/audit-test-coverage.mjs` so that `--fail-under` and default coverage reporting evaluate real V8 execution coverage metrics (`statements`, `branches`, `functions`, `lines` from `vitest --coverage` / `coverage/coverage-summary.json`), rather than computing `coveragePercent` solely from component filename matching (`testedCount / totalComponents`).
- [x] Run `npm run ai:test` and `node scripts/audit-test-coverage.mjs --v8` to verify all component unit tests pass with zero warnings and full keyboard navigation coverage.
