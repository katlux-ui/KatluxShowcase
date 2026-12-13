# [TASK-234] Update coverage audit script to measure real coverage and assertions and wire threshold script

- **Status**: `[x] CLOSED`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `v0.5.0-alpha`
- **Component / Package**: scripts/audit-test-coverage.mjs, package.json
- **Type**: `Testing`
- **Related Tasks**: None
- **Assignee**: Unassigned
- **Created At**: 2026-12-03T07:29:49.951Z
- **Updated**: 2026-12-03
- **Closed At**: 2026-12-03T07:45:47.638Z

---

## 1. Objective

`scripts/audit-test-coverage.mjs` inspects only `tests/toolkit/` instead of the full unit test layout (`packages/*/tests/**/*.spec.ts`, `apps/**/*.spec.ts`, `tests/**/*.test.ts`), still tracks filename presence counts, does not report assertion/test-case density or per-component V8 execution coverage, and its `--fail-under` threshold flag is not wired to any npm script in `package.json`.

---

## 2. Scope & Requirements

scripts/audit-test-coverage.mjs, package.json

---

## 3. Notes

Split out from TASK-189 so each concern is tracked and verified independently.

---

## 4. Acceptance Criteria

- [x] scripts/audit-test-coverage.mjs discovers unit tests across the full workspace test layout (tests/**/*.test.ts, packages/*/tests/**/*.spec.ts, apps/**/*.spec.ts) instead of only tests/toolkit/
- [x] scripts/audit-test-coverage.mjs measures and reports real coverage and test assertion/case metrics (V8 per-component/package execution coverage and test/expect counts) rather than relying solely on filename presence counts
- [x] The --fail-under threshold check is wired to an npm script in package.json and passes/enforces configured thresholds
- [x] Full npm run ai:test and npm run ai:check pass cleanly
