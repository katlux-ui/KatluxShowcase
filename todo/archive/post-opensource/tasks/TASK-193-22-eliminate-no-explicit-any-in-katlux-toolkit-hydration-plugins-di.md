# [TASK-193-22] Eliminate no-explicit-any in @katlux/toolkit hydration, plugins, directives, server, and utils

- **Status**: `[x] CLOSED`
- **Priority**: `P3 (Low)`
- **Target Milestone**: `v0.5.0-alpha`
- **Component / Package**: @katlux/toolkit
- **Type**: `Refactor`
- **Parent Task**: `TASK-193`
- **Related Tasks**: TASK-193-12
- **Assignee**: Unassigned
- **Created At**: 2026-12-10T00:47:23.723Z
- **Updated**: 2026-12-10
- **Closed At**: 2026-12-10T14:08:30.026Z

---

## 1. Objective

Resolve the 34 @typescript-eslint/no-explicit-any warnings across 8 runtime infrastructure files in @katlux/toolkit (hydration, plugins, directives, server, and utils).

---

## 2. Scope & Requirements

packages/katlux-toolkit/src/runtime/{hydration,plugins,directives,server,utils}/** (8 files) and eslint.config.mjs override promotion

---

## 3. Acceptance Criteria

- [x] Replace unintended explicit any usages in packages/katlux-toolkit/src/runtime/hydration/** (1 file, 10 warnings) and plugins/** (2 files, 5 warnings)
- [x] Replace unintended explicit any usages in packages/katlux-toolkit/src/runtime/directives/** (1 file, 1), server/** (1 file, 3), and utils/** (3 files, 15)
- [x] Update eslint.config.mjs to enforce @typescript-eslint/no-explicit-any as error on these cleaned subdirectories
- [x] Verify npm run ai:check and npm run ai:test pass cleanly
