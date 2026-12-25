# [TASK-193-17] Eliminate no-explicit-any in @katlux/providers types, utils, hydration, and declarations

- **Status**: `[x] CLOSED`
- **Priority**: `P3 (Low)`
- **Target Milestone**: `v0.5.0-alpha`
- **Component / Package**: @katlux/providers
- **Type**: `Refactor`
- **Parent Task**: `TASK-193`
- **Related Tasks**: TASK-193-12
- **Assignee**: Unassigned
- **Created At**: 2026-12-10T00:47:13.131Z
- **Updated**: 2026-12-10
- **Closed At**: 2026-12-10T04:20:35.048Z

---

## 1. Objective

Resolve the 142 @typescript-eslint/no-explicit-any warnings across 15 files in @katlux/providers shared types, utils, hydration, and declaration files without breaking downstream generic provider signatures.

---

## 2. Scope & Requirements

packages/katlux-providers/services/{types,utils,hydration}/**, packages/katlux-providers/services/env.d.ts, packages/katlux-providers/global.d.ts, and eslint.config.mjs override promotion

---

## 3. Acceptance Criteria

- [x] Replace unintended explicit any usages in services/types/** (5 files, 45 warnings) and services/utils/** (5 files, 67 warnings)
- [x] Replace unintended explicit any usages in services/hydration/** (3 files, 27 warnings), services/env.d.ts (2 warnings), and global.d.ts (1 warning)
- [x] Update eslint.config.mjs to enforce @typescript-eslint/no-explicit-any as error on these cleaned modules
- [x] Verify npm run ai:check and npm run ai:test pass cleanly
