# [TASK-232] Expand zero-warnings test hook in tests/setup.ts to all unit test files

- **Status**: `[x] CLOSED`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `v0.5.0-alpha`
- **Component / Package**: tests/setup.ts
- **Type**: `Testing`
- **Related Tasks**: None
- **Assignee**: Unassigned
- **Created At**: 2026-12-03T07:29:20.698Z
- **Updated**: 2026-12-03
- **Closed At**: 2026-12-03T09:42:53.386Z

---

## 1. Objective

The zero-warnings hook in `tests/setup.ts:210-213` only applies to `tests/toolkit/*.unit.test.ts` (32 files), leaving `packages/*/tests/**/*.spec.ts` and `apps/**/*.spec.ts` outside the warning-catching guard.

---

## 2. Scope & Requirements

tests/setup.ts and any unit tests emitting unexpected warnings

---

## 3. Notes

Split out from TASK-189 so each concern is tracked and verified independently.

---

## 4. Notes

Expanded zero-warnings test hook in tests/setup.ts (isUnitTest) to cover tests/**/*.test.ts, packages/*/tests/**/*.spec.ts, and apps/**/*.spec.ts, exposed global allowExpectedWarnings helper, fixed unintended Vue/lifecycle/runtime warnings across toolkit/charts composables and components, wrapped intentional warning tests, and verified full npm run ai:test (485 files, 3444 tests) and npm run ai:check (0 errors across 13 targets) pass cleanly.

---

## 5. Acceptance Criteria

- [x] isToolkitUnitTest() / zero-warnings hook in tests/setup.ts applies to all unit test files across tests/**/*.test.ts, packages/*/tests/**/*.spec.ts, and apps/**/*.spec.ts
- [x] Any existing unit tests emitting unexpected console.warn, console.error, or Vue warnings are fixed or wrapped with allowExpectedWarnings where intentional
- [x] Full npm run ai:test and npm run ai:check pass cleanly
