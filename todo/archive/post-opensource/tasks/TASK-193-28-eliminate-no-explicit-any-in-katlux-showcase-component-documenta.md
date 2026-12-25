# [TASK-193-28] Eliminate no-explicit-any in @katlux/showcase component documentation pages

- **Status**: `[x] CLOSED`
- **Priority**: `P3 (Low)`
- **Target Milestone**: `v0.5.0-alpha`
- **Component / Package**: @katlux/showcase
- **Type**: `Refactor`
- **Parent Task**: `TASK-193`
- **Related Tasks**: TASK-193-12, TASK-193-27
- **Assignee**: Unassigned
- **Created At**: 2026-12-10T00:47:34.412Z
- **Updated**: 2026-12-10
- **Closed At**: 2026-12-10T21:47:30.371Z

---

## 1. Objective

Resolve the 115 @typescript-eslint/no-explicit-any warnings across 20 component documentation pages in apps/showcase/pages/components.

---

## 2. Scope & Requirements

apps/showcase/pages/components/** (20 files)

---

## 3. Acceptance Criteria

- [x] Replace unintended explicit any usages in apps/showcase/pages/components/** (20 files, 117 warnings) with typed example row/node/handler definitions
- [x] Verify npm run ai:check and npm run ai:test pass cleanly
