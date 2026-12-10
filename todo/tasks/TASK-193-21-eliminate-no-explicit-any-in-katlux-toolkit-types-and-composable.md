# [TASK-193-21] Eliminate no-explicit-any in @katlux/toolkit types and composables

- **Status**: `[ ] TODO`
- **Priority**: `P3 (Low)`
- **Target Milestone**: `v0.5.0-alpha`
- **Component / Package**: @katlux/toolkit
- **Type**: `Refactor`
- **Related Tasks**: TASK-193-12
- **Assignee**: Unassigned
- **Created At**: 2026-12-10T00:47:23.521Z

---

## 1. Objective

Resolve the 303 @typescript-eslint/no-explicit-any warnings across 13 core files in @katlux/toolkit: types.ts (94 warnings), root src files (2 files, 23 warnings), and runtime/composables (10 files, 186 warnings).

---

## 2. Scope & Requirements

packages/katlux-toolkit/types.ts, packages/katlux-toolkit/src/*, packages/katlux-toolkit/src/runtime/composables/** (13 files), and eslint.config.mjs override promotion

---

## 3. Acceptance Criteria

- [ ] Replace unintended explicit any usages in packages/katlux-toolkit/types.ts (94 warnings) and root src files (module.ts and global/entry files, 2 files, 23 warnings)
- [ ] Replace unintended explicit any usages in packages/katlux-toolkit/src/runtime/composables/** (10 files, 186 warnings) without breaking generic composable signatures
- [ ] Update eslint.config.mjs to enforce @typescript-eslint/no-explicit-any as error on packages/katlux-toolkit/types.ts and packages/katlux-toolkit/src/runtime/composables/**
- [ ] Verify npm run ai:check and npm run ai:test pass cleanly
