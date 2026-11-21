# [DEBT-054] Enforce Zero Console and Vue Warnings in Component Unit Tests

- **Status**: `[x] CLOSED`
- **Priority**: `P1 (High)`
- **Target Milestone**: `v0.4.0-alpha`
- **Component / Package**: tests/setup.ts, tests/toolkit/**
- **Type**: `Testing`
- **Assignee**: Unassigned
- **Created At**: 2026-11-20T17:25:39.113Z
- **Updated**: 2026-11-20
- **Closed At**: 2026-11-20T17:48:19.083Z

---

## 1. Objective

Component unit tests in tests/toolkit/ claim zero warnings in test titles, yet none of the 31+ unit test files monitor console.warn, console.error, or Vue's warnHandler, and tests/setup.ts has no warning spy or failure hook. One test file explicitly silences warnings. Split from DEBT-051.

---

## 2. Scope & Requirements

1. Add automatic console.warn / console.error / Vue warnHandler tracking in tests/setup.ts (with an explicit opt-in helper for negative tests). 2. Remove warning suppression and fix any underlying warnings across tests/toolkit/*.unit.test.ts.

---

## 3. Acceptance Criteria

- [x] Add shared console.warn, console.error, and Vue warnHandler tracking in tests/setup.ts with an explicit opt-in helper for negative tests that intentionally trigger warnings.
- [x] Remove any test-side warning suppression in tests/toolkit/*.unit.test.ts that hides real component warnings.
- [x] Run npm run ai:test and verify all 31+ component unit test files in tests/toolkit/ pass with zero unexpected warnings.
