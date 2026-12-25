# [TASK-193-14] Eliminate no-explicit-any in @katlux/preset-modern runtime src

- **Status**: `[x] CLOSED`
- **Priority**: `P3 (Low)`
- **Target Milestone**: `v0.5.0-alpha`
- **Component / Package**: @katlux/preset-modern
- **Type**: `Refactor`
- **Parent Task**: `TASK-193`
- **Related Tasks**: TASK-193-12
- **Assignee**: Unassigned
- **Created At**: 2026-12-10T00:47:12.515Z
- **Updated**: 2026-12-10
- **Closed At**: 2026-12-10T01:18:46.899Z

---

## 1. Objective

Resolve the 28 @typescript-eslint/no-explicit-any warnings across 7 runtime source files in packages/katlux-preset-modern/src without altering public component or preset APIs.

---

## 2. Scope & Requirements

packages/katlux-preset-modern/src/** (7 files) and eslint.config.mjs override promotion

---

## 3. Acceptance Criteria

- [x] Replace unintended explicit any usages in packages/katlux-preset-modern/src (7 files, 28 warnings) with strict TypeScript types
- [x] Promote @typescript-eslint/no-explicit-any to error for packages/katlux-preset-modern/src/** in eslint.config.mjs
- [x] Verify npm run ai:check and npm run ai:test pass cleanly
