# [TASK-193-15] Eliminate no-explicit-any in @katlux/block-charts runtime src

- **Status**: `[x] CLOSED`
- **Priority**: `P3 (Low)`
- **Target Milestone**: `v0.5.0-alpha`
- **Component / Package**: @katlux/block-charts
- **Type**: `Refactor`
- **Parent Task**: `TASK-193`
- **Related Tasks**: TASK-193-12
- **Assignee**: Unassigned
- **Created At**: 2026-12-10T00:47:12.753Z
- **Updated**: 2026-12-10
- **Closed At**: 2026-12-10T02:28:19.120Z

---

## 1. Objective

Resolve the 79 @typescript-eslint/no-explicit-any warnings across 14 runtime source files in packages/katlux-block-charts/src while preserving public chart component and composable generic signatures.

---

## 2. Scope & Requirements

packages/katlux-block-charts/src/** (14 files) and eslint.config.mjs override promotion

---

## 3. Acceptance Criteria

- [x] Replace unintended explicit any usages in packages/katlux-block-charts/src (14 files, 79 warnings) with typed chart series/data/event interfaces
- [x] Promote @typescript-eslint/no-explicit-any to error for packages/katlux-block-charts/src/** in eslint.config.mjs
- [x] Verify npm run ai:check and npm run ai:test pass cleanly
