# [TASK-193-29] Eliminate no-explicit-any in @katlux/showcase blocks, providers, and presetting pages

- **Status**: `[x] CLOSED`
- **Priority**: `P3 (Low)`
- **Target Milestone**: `v0.5.0-alpha`
- **Component / Package**: @katlux/showcase
- **Type**: `Refactor`
- **Parent Task**: `TASK-193`
- **Related Tasks**: TASK-193-12, TASK-193-27, TASK-193-28
- **Assignee**: Unassigned
- **Created At**: 2026-12-10T00:47:34.608Z
- **Updated**: 2026-12-10
- **Closed At**: 2026-12-10T22:10:56.677Z

---

## 1. Objective

Resolve the 27 @typescript-eslint/no-explicit-any warnings across 11 pages in apps/showcase/pages/blocks, apps/showcase/pages/providers, and apps/showcase/pages/presetting.

---

## 2. Scope & Requirements

apps/showcase/pages/{blocks,providers,presetting}/** (11 files) and eslint.config.mjs override promotion

---

## 3. Acceptance Criteria

- [x] Replace unintended explicit any usages in apps/showcase/pages/blocks/** (7 files, 15 warnings)
- [x] Replace unintended explicit any usages in apps/showcase/pages/providers/** (3 files, 10 warnings) and pages/presetting/** (1 file, 2 warnings)
- [x] Promote apps/showcase/** (excluding showcase tests if governed by test-layer policy) to error in eslint.config.mjs once all showcase tasks are complete
- [x] Verify npm run ai:check and npm run ai:test pass cleanly
