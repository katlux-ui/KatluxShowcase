# [TASK-193-12] Address @typescript-eslint/no-explicit-any debt and define test vs runtime lint policy

- **Status**: `[ ] TODO`
- **Priority**: `P3 (Low)`
- **Target Milestone**: `v0.5.0-alpha`
- **Component / Package**: eslint
- **Type**: `Refactor`
- **Related Tasks**: TASK-193-02
- **Assignee**: Unassigned
- **Created At**: 2026-12-09T20:52:04.611Z

---

## 1. Objective

@typescript-eslint/no-explicit-any currently emits 5,249 warnings across 560 files and is hidden by lint --quiet. Resolving 5,249 violations requires a dedicated phased effort and explicit policy separating runtime library code from test mocks/fixtures.

---

## 2. Scope & Requirements

eslint.config.mjs and up to 560 files across packages/*, apps/showcase, and tests/

---

## 3. Acceptance Criteria

- [ ] Define explicit policy in eslint.config.mjs for @typescript-eslint/no-explicit-any (e.g. enforce error in runtime package src/ vs allow/warn in tests/ or phase per-package cleanup)
- [ ] Replace unintended any usages in scoped runtime packages without breaking public generic signatures
- [ ] Verify npm run ai:check and npm run ai:test pass cleanly
