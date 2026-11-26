# [TASK-184] Audit superficial branch coverage tests, expand package thresholds, and review commit b75c946

- **Status**: `[ ] TODO`
- **Priority**: `P1 (High)`
- **Target Milestone**: `post-opensource`
- **Assignee**: Unassigned
- **Created At**: 2026-11-26T01:57:59.754Z
- **Updated**: 2026-11-26

---

## 1. Objective

Branch coverage was partially inflated by tests that only execute lines without verifying behavior. While there are no configuration cheats (zero exemptions/skips), the threshold is only measured globally and in 2 of 9 packages (`vitest.config.ts:24-40`).

Across 63 `*.branches*.spec.ts` files (200+ tests), nearly half of sampled tests do not verify behavior:
- `apiClientProviders.branches.spec.ts:39-77` makes 18 calls with zero `expect` assertions
- One test only asserts `toBeDefined()` after sorting and filtering
- `sortLogic.branches.spec.ts:30` asserts array length instead of sort order

Additionally, production code behavior was modified under a coverage commit title (`commit b75c946`). Audit and strengthen these branch tests, expand per-package coverage thresholds, and review/fix the production code change in `b75c946`.

---

## 2. Scope & Requirements

vitest.config.ts, *.branches*.spec.ts test files, commit b75c946

---

## 3. Acceptance Criteria

- [ ] All sampled *.branches*.spec.ts files verify actual behavior instead of just executing lines or using trivial assertions
- [ ] Branch coverage thresholds are enforced across all 9 packages rather than only globally and in 2 packages
- [ ] Unintended production code behavior change from commit b75c946 is reviewed and reverted or properly documented/tested
