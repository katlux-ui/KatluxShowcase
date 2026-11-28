# [TASK-184-02] Audit and strengthen DataProvider branch coverage specs

- **Status**: `[ ] TODO`
- **Priority**: `P1 (High)`
- **Target Milestone**: `post-opensource`
- **Component / Package**: `@katlux/providers` (`packages/katlux-providers/tests/DataProvider/**`)
- **Type**: `Testing / Quality`
- **Assignee**: Unassigned
- **Created At**: 2026-11-29T01:40:00.000Z
- **Updated**: 2026-11-29

---

## 1. Objective

Audit all 21 `*.branches*.spec.ts` files under `packages/katlux-providers/tests/DataProvider/**` (including `apiClientProviders.branches.spec.ts:39-77`, which makes 18 calls with zero `expect` assertions) and replace execution-only tests and trivial `toBeDefined()` assertions with meaningful behavioral assertions while maintaining >=80% branch coverage.

---

## 2. Scope & Requirements

- `packages/katlux-providers/tests/DataProvider/**/*.branches*.spec.ts`

---

## 3. Acceptance Criteria

- [ ] Every test in `packages/katlux-providers/tests/DataProvider/**/*.branches*.spec.ts` has meaningful behavioral assertions (zero assertionless tests or superficial `toBeDefined()`-only checks)
- [ ] `apiClientProviders.branches.spec.ts:39-77` asserts actual outputs, state transitions, or side effects for each exercised branch
- [ ] Full unit test suite (`npm run ai:test`) and `npm run ai:check` pass with coverage thresholds met

