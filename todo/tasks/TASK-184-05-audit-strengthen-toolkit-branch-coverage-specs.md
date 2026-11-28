# [TASK-184-05] Audit and strengthen @katlux/toolkit branch coverage specs

- **Status**: `[ ] TODO`
- **Priority**: `P1 (High)`
- **Target Milestone**: `post-opensource`
- **Component / Package**: `@katlux/toolkit` (`packages/katlux-toolkit/tests/**`)
- **Type**: `Testing / Quality`
- **Assignee**: Unassigned
- **Created At**: 2026-11-29T01:40:00.000Z
- **Updated**: 2026-11-29

---

## 1. Objective

Audit all 13 `*.branches*.spec.ts` files under `packages/katlux-toolkit/tests/**` (components, composables, directives, and utils) and strengthen any execution-only tests or trivial `toBeDefined()` assertions to verify actual rendered output, events, composable state, and utility behavior.

---

## 2. Scope & Requirements

- `packages/katlux-toolkit/tests/**/*.branches*.spec.ts`

---

## 3. Acceptance Criteria

- [ ] Every test in `packages/katlux-toolkit/tests/**/*.branches*.spec.ts` verifies actual behavior rather than merely executing lines or using trivial assertions
- [ ] Full unit test suite (`npm run ai:test`) and `npm run ai:check` pass with coverage thresholds met

