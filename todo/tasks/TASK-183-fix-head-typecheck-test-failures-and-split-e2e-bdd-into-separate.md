# [TASK-183] Fix HEAD typecheck/test failures and split e2e/BDD into separate CI job

- **Status**: `[x] CLOSED`
- **Priority**: `P1 (High)`
- **Target Milestone**: `v0.5.0-opensource`
- **Assignee**: Unassigned
- **Created At**: 2026-11-26T01:57:59.040Z
- **Updated**: 2026-11-26

---

## 1. Objective

HEAD is currently red locally: root typecheck reports 59 errors across 20 test files (16 introduced by the three "increase branch coverage" commits), and one test fails with `dp.setSort is not a function` (`packages/katlux-providers/tests/DataProvider/ADataProvider.branches.spec.ts:25-27`).

In `.github/workflows/ci.yml:36-58`, CI runs as a single sequential job (`lint -> typecheck -> build -> coverage -> e2e -> BDD`), so any failing step stops all subsequent steps. Repo notes record branch coverage between Nov 18-24 at 70%, 85%, and 77% (`todo/tasks/DEBT-048-*.md`), meaning CI likely stopped at `coverage` and the restored `e2e` and `BDD` steps never ran; Nov 21 and 24 releases still went out because release preflight lacks coverage.

Fix: Split `e2e` and `BDD` into a separate CI job, and resolve the 59 root typecheck errors and `dp.setSort` test failure.

---

## 2. Scope & Requirements

- .github/workflows/ci.yml
- packages/katlux-providers/tests/DataProvider/ADataProvider.branches.spec.ts
- Root (59), providers test config (51), and toolkit test config (8) branch-test typecheck errors

---

## 3. Notes

Merged full 118-error scope and env-specific test resilience from duplicate TASK-209.

---

## 4. Acceptance Criteria

- [x] Root typecheck passes with 0 errors across all test files
- [x] ADataProvider.branches.spec.ts dp.setSort is not a function failure is resolved
- [x] e2e and BDD steps are split into a separate CI job in .github/workflows/ci.yml so coverage failures do not silently skip them
- [x] Resolve all 118 branch-test typecheck errors across root (59), providers test config (51), and toolkit test config (8) (merged from TASK-209)
- [x] Harden or guard environment-specific test failures (Windows symlink permissions, git timeouts under load, CRLF line endings)
