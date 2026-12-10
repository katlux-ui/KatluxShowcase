# [TASK-193-14] Eliminate no-explicit-any in @katlux/preset-modern runtime src

- **Status**: `[ ] TODO`
- **Priority**: `P3 (Low)`
- **Target Milestone**: `v0.5.0-alpha`
- **Component / Package**: @katlux/preset-modern
- **Type**: `Refactor`
- **Related Tasks**: TASK-193-12
- **Assignee**: Unassigned
- **Created At**: 2026-12-10T00:47:12.515Z

---

## 1. Objective

Resolve the 28 @typescript-eslint/no-explicit-any warnings across 7 runtime source files in packages/katlux-preset-modern/src without altering public component or preset APIs.

---

## 2. Scope & Requirements

packages/katlux-preset-modern/src/** (7 files) and eslint.config.mjs override promotion

---

## 3. Acceptance Criteria

- [ ] Replace unintended explicit any usages in packages/katlux-preset-modern/src (7 files, 28 warnings) with strict TypeScript types
- [ ] Promote @typescript-eslint/no-explicit-any to error for packages/katlux-preset-modern/src/** in eslint.config.mjs
- [ ] Verify npm run ai:check and npm run ai:test pass cleanly
