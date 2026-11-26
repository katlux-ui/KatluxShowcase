# [TASK-189] Expand zero-warnings test hook, keyboard navigation tests, and coverage audit script

- **Status**: `[ ] TODO`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `post-opensource`
- **Assignee**: Unassigned
- **Created At**: 2026-11-26T01:58:03.646Z
- **Updated**: 2026-11-26

---

## 1. Objective

The "zero warnings" and "keyboard navigation" criteria are still narrowly applied:
- The warning-catching hook in `tests/setup.ts:210-213` only applies to `tests/toolkit/*.unit.test.ts` (32 of 435 files), leaving the new test layout outside the hook.
- Keyboard navigation tests exist in only 7 of 32 files.
- `scripts/audit-test-coverage.mjs:20` still counts filenames, and its threshold flag is not wired to any npm script.

---

## 2. Scope & Requirements

tests/setup.ts, scripts/audit-test-coverage.mjs, unit test suite

---

## 3. Acceptance Criteria

- [ ] Zero-warnings hook in tests/setup.ts applies to all unit test files including the new test layout
- [ ] Keyboard navigation test coverage is expanded beyond 7 of 32 files
- [ ] scripts/audit-test-coverage.mjs measures actual coverage/assertions rather than filename counts and its threshold flag is wired to a script
