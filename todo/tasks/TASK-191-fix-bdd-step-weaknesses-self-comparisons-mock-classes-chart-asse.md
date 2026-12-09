# [TASK-191] Fix BDD step weaknesses (self-comparisons, mock classes, chart assertions, audit script, BUG-087)

- **Status**: `[x] CLOSED`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `v0.5.0-alpha`
- **Assignee**: Unassigned
- **Created At**: 2026-11-26T01:58:05.125Z
- **Updated**: 2026-12-04
- **Closed At**: 2026-12-04T17:23:39.803Z

---

## 1. Objective

The browser/BDD test suite has 293 step definitions and 445 assertions with no assertion-free `Then` steps or skipped scenarios, but several weaknesses remain:
- 22 assertions compare a parameter to itself.
- `tests/bdd/steps/providers.steps.ts:87-157` tests a class defined inside the step file rather than the actual product.
- `tests/bdd/steps/blocks.steps.ts:114-164` chart zoom/pan steps only assert that the chart is visible.
- `scripts/audit-bdd-steps.mjs` forbids silent guards but does not require `expect` and can be bypassed with `expect(x).toBeGreaterThanOrEqual(0)`.
- A bug record (`BUG-087`) was closed by deleting its scenario.

---

## 2. Scope & Requirements

tests/bdd/steps/providers.steps.ts, tests/bdd/steps/blocks.steps.ts, scripts/audit-bdd-steps.mjs, BUG-087

---

## 3. Acceptance Criteria

- [x] Replace 22 self-comparing assertions in BDD steps with meaningful assertions
- [x] Refactor providers.steps.ts to test actual product code instead of an inline class
- [x] Strengthen chart zoom/pan steps to verify actual zoom/pan state rather than only visibility
- [x] Update scripts/audit-bdd-steps.mjs to require meaningful expect assertions and prevent trivial toBeGreaterThanOrEqual(0) bypasses
- [x] Restore/fix the BUG-087 scenario that was closed by deletion
