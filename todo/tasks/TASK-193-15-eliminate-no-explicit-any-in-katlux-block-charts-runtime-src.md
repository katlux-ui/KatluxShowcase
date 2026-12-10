# [TASK-193-15] Eliminate no-explicit-any in @katlux/block-charts runtime src

- **Status**: `[ ] TODO`
- **Priority**: `P3 (Low)`
- **Target Milestone**: `v0.5.0-alpha`
- **Component / Package**: @katlux/block-charts
- **Type**: `Refactor`
- **Related Tasks**: TASK-193-12
- **Assignee**: Unassigned
- **Created At**: 2026-12-10T00:47:12.753Z

---

## 1. Objective

Resolve the 79 @typescript-eslint/no-explicit-any warnings across 14 runtime source files in packages/katlux-block-charts/src while preserving public chart component and composable generic signatures.

---

## 2. Scope & Requirements

packages/katlux-block-charts/src/** (14 files) and eslint.config.mjs override promotion

---

## 3. Acceptance Criteria

- [ ] Replace unintended explicit any usages in packages/katlux-block-charts/src (14 files, 79 warnings) with typed chart series/data/event interfaces
- [ ] Promote @typescript-eslint/no-explicit-any to error for packages/katlux-block-charts/src/** in eslint.config.mjs
- [ ] Verify npm run ai:check and npm run ai:test pass cleanly
