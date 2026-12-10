# [TASK-193-18] Eliminate no-explicit-any in @katlux/providers DataProvider

- **Status**: `[ ] TODO`
- **Priority**: `P3 (Low)`
- **Target Milestone**: `v0.5.0-alpha`
- **Component / Package**: @katlux/providers
- **Type**: `Refactor`
- **Related Tasks**: TASK-193-12, TASK-193-17
- **Assignee**: Unassigned
- **Created At**: 2026-12-10T00:47:22.901Z

---

## 1. Objective

Resolve the 255 @typescript-eslint/no-explicit-any warnings across 17 runtime files in packages/katlux-providers/services/DataProvider without breaking generic data provider public APIs.

---

## 2. Scope & Requirements

packages/katlux-providers/services/DataProvider/** (17 files) and eslint.config.mjs override promotion

---

## 3. Acceptance Criteria

- [ ] Replace unintended explicit any usages in packages/katlux-providers/services/DataProvider/** (17 files, 255 warnings) while preserving generic TDataRow/ITreeNode signatures
- [ ] Update eslint.config.mjs to enforce @typescript-eslint/no-explicit-any as error on packages/katlux-providers/services/DataProvider/**
- [ ] Verify npm run ai:check and npm run ai:test pass cleanly
