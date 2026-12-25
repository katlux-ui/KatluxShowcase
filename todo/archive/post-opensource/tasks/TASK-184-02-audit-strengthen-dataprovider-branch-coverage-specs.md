# [TASK-184-02] Audit and strengthen DataProvider branch coverage specs

- **Status**: `[x] CLOSED`
- **Priority**: `P1 (High)`
- **Target Milestone**: `post-opensource`
- **Component / Package**: `@katlux/providers` (`packages/katlux-providers/tests/DataProvider/**`)
- **Type**: `Testing / Quality`
- **Parent Task**: `TASK-184`
- **Assignee**: Unassigned
- **Created At**: 2026-11-29T01:40:00.000Z
- **Updated**: 2026-11-29
- **Closed At**: 2026-11-29T02:39:30.000Z

---

## 1. Objective

Audit all 21 `*.branches*.spec.ts` files under `packages/katlux-providers/tests/DataProvider/**` (including `apiClientProviders.branches.spec.ts:39-77`, which makes 18 calls with zero `expect` assertions) and replace execution-only tests and trivial `toBeDefined()` assertions with meaningful behavioral assertions while maintaining >=80% branch coverage.

---

## 2. Scope & Requirements

- `packages/katlux-providers/tests/DataProvider/**/*.branches*.spec.ts`

---

## 3. Acceptance Criteria

- [x] Every test in `packages/katlux-providers/tests/DataProvider/**/*.branches*.spec.ts` has meaningful behavioral assertions (zero assertionless tests or superficial `toBeDefined()`-only checks)
- [x] `apiClientProviders.branches.spec.ts:39-77` asserts actual outputs, state transitions, or side effects for each exercised branch
- [x] Full unit test suite (`npm run ai:test`) and `npm run ai:check` pass with coverage thresholds met (all 461 test files / 3,273 tests pass; coverage thresholds met with 80.54% branches, 89.12% statements, 91.29% functions, 91.23% lines; all TypeScript typecheck targets pass and 0 ESLint errors on modified files; 5 pre-existing unrelated `no-restricted-imports` lint errors remain in `@katlux/mcp-core` and `@katlux/mcp-helper`)
