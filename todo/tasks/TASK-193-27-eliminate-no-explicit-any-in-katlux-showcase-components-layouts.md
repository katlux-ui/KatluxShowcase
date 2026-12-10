# [TASK-193-27] Eliminate no-explicit-any in @katlux/showcase components, layouts, server, and utils

- **Status**: `[ ] TODO`
- **Priority**: `P3 (Low)`
- **Target Milestone**: `v0.5.0-alpha`
- **Component / Package**: @katlux/showcase
- **Type**: `Refactor`
- **Related Tasks**: TASK-193-12
- **Assignee**: Unassigned
- **Created At**: 2026-12-10T00:47:34.202Z

---

## 1. Objective

Resolve the 98 @typescript-eslint/no-explicit-any warnings across 13 non-page files in apps/showcase (components, layouts, data, server, utils, and showcase tests).

---

## 2. Scope & Requirements

apps/showcase/{components,layouts,data,server,utils,tests}/** (13 files)

---

## 3. Acceptance Criteria

- [ ] Replace unintended explicit any usages in apps/showcase/components/** (7 files, 59 warnings) and layouts/utils/data (4 files, 6 warnings)
- [ ] Replace unintended explicit any usages in apps/showcase/server/** (1 file, 4 warnings) and apps/showcase/tests/** (1 file, 29 warnings)
- [ ] Verify npm run ai:check and npm run ai:test pass cleanly
