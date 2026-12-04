# [TASK-189] Expand zero-warnings test hook, keyboard navigation tests, and coverage audit script (Umbrella Tracker)

- **Status**: `[x] CLOSED`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `v0.5.0-alpha`
- **Component / Package**: tests/setup.ts, @katlux/toolkit, scripts/audit-test-coverage.mjs
- **Assignee**: Unassigned
- **Created At**: 2026-11-26T01:58:03.646Z
- **Updated**: 2026-12-04
- **Closed At**: 2026-12-04T16:13:37.942Z

---

## 1. Objective

Umbrella tracker split into single-concern tasks per the One Task = One Concern policy:

| Task | Status | Scope | Focus |
| :--- | :--- | :--- | :--- |
| `TASK-232` | `[x] CLOSED` | `tests/setup.ts` | Expand zero-warnings hook to all unit test files |
| `TASK-233` | `[x] CLOSED` | `@katlux/toolkit` | Expand keyboard navigation test coverage across toolkit components |
| `TASK-234` | `[x] CLOSED` | `scripts/audit-test-coverage.mjs`, `package.json` | Measure real coverage/assertions across full test layout and wire threshold script |

---

## 2. Scope & Requirements

See linked tasks TASK-232, TASK-233, TASK-234

---

## 3. Notes

Split original multi-concern ticket into three single-concern tasks; TASK-189 now focuses solely on scripts/audit-test-coverage.mjs and its npm script wiring.

---

## 4. Notes

Split into three single-concern tasks: TASK-232 (zero-warnings hook), TASK-233 (keyboard navigation tests), and TASK-234 (coverage audit script & threshold wiring). Keep TASK-189 open as umbrella tracker until all three child tasks are closed.

---

## 5. Notes

All three split child tasks (TASK-232, TASK-233, TASK-234) are closed and verified (`npm run audit:coverage:check`, `npm run ai:check`, and `npm run ai:test` all pass).

---

## 6. Acceptance Criteria

- [x] Zero-warnings hook in tests/setup.ts applies to all unit test files including the new test layout
- [x] Keyboard navigation test coverage is expanded beyond 7 of 32 files
- [x] scripts/audit-test-coverage.mjs measures actual coverage/assertions rather than filename counts and its threshold flag is wired to a script
