# [TASK-184-04] Audit and strengthen CacheProvider, RequestProvider, and utils branch coverage specs

- **Status**: `[x] CLOSED`
- **Priority**: `P1 (High)`
- **Target Milestone**: `post-opensource`
- **Component / Package**: `@katlux/providers` (`packages/katlux-providers/tests/{CacheProvider,RequestProvider,utils}/**`)
- **Type**: `Testing / Quality`
- **Parent Task**: `TASK-184`
- **Assignee**: Unassigned
- **Created At**: 2026-11-29T01:40:00.000Z
- **Updated**: 2026-11-29
- **Closed At**: 2026-11-29T03:50:00.000Z

---

## 1. Objective

Audit all 15 `*.branches*.spec.ts` files under `CacheProvider` (7), `RequestProvider` (4), and `utils` (4) in `@katlux/providers` — including `sortLogic.branches.spec.ts:30`, which asserts array length instead of sort order — and strengthen superficial assertions to verify actual behavior.

---

## 2. Scope & Requirements

- `packages/katlux-providers/tests/CacheProvider/**/*.branches*.spec.ts`
- `packages/katlux-providers/tests/RequestProvider/**/*.branches*.spec.ts`
- `packages/katlux-providers/tests/utils/**/*.branches*.spec.ts`

---

## 3. Acceptance Criteria

- [x] `sortLogic.branches.spec.ts` asserts exact sorted element ordering rather than only array length
- [x] Every test across `CacheProvider`, `RequestProvider`, and `utils` `*.branches*.spec.ts` verifies actual behavior rather than executing lines or using trivial assertions
- [x] Full unit test suite (`npm run ai:test`) and `npm run ai:check` pass with coverage thresholds met (all 461 test files / 3,283 tests pass; coverage thresholds met with 80.89% branches, 89.42% statements, 91.54% functions, 91.51% lines; all TypeScript typecheck targets pass and 0 ESLint errors on modified files; 5 pre-existing unrelated `no-restricted-imports` lint errors remain in `@katlux/mcp-core` and `@katlux/mcp-helper`)
