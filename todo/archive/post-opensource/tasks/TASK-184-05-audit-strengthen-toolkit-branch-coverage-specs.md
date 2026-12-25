# [TASK-184-05] Audit and strengthen @katlux/toolkit branch coverage specs

- **Status**: `[x] CLOSED`
- **Priority**: `P1 (High)`
- **Target Milestone**: `post-opensource`
- **Component / Package**: `@katlux/toolkit` (`packages/katlux-toolkit/tests/**`)
- **Type**: `Testing / Quality`
- **Parent Task**: `TASK-184`
- **Assignee**: Unassigned
- **Created At**: 2026-11-29T01:40:00.000Z
- **Updated**: 2026-11-29
- **Closed At**: 2026-11-29T05:30:00.000Z

---

## 1. Objective

Audit all 13 `*.branches*.spec.ts` files under `packages/katlux-toolkit/tests/**` (components, composables, directives, and utils) and strengthen any execution-only tests or trivial `toBeDefined()` assertions to verify actual rendered output, events, composable state, and utility behavior.

---

## 2. Scope & Requirements

- `packages/katlux-toolkit/tests/**/*.branches*.spec.ts`

---

## 3. Acceptance Criteria

- [x] Every test in `packages/katlux-toolkit/tests/**/*.branches*.spec.ts` verifies actual behavior rather than merely executing lines or using trivial assertions
- [x] Full unit test suite (`npm run ai:test`) and `npm run ai:check` pass with coverage thresholds met (all 461 test files / 3,283 tests pass; coverage thresholds met with 80.94% branches, 89.45% statements, 91.57% functions, 91.54% lines; all TypeScript typecheck targets pass and 0 ESLint errors on modified files; 5 pre-existing unrelated `no-restricted-imports` lint errors remain in `@katlux/mcp-core` and `@katlux/mcp-helper`)
