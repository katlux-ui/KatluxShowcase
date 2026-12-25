# [TASK-193-10] Fix and promote @typescript-eslint/unified-signatures lint rule

- **Status**: `[x] CLOSED`
- **Priority**: `P3 (Low)`
- **Target Milestone**: `v0.5.0-alpha`
- **Component / Package**: eslint
- **Type**: `Refactor`
- **Parent Task**: `TASK-193`
- **Related Tasks**: TASK-193-02
- **Assignee**: Unassigned
- **Created At**: 2026-12-09T20:52:04.232Z
- **Updated**: 2026-12-09
- **Closed At**: 2026-12-09T23:25:03.701Z

---

## 1. Objective

@typescript-eslint/unified-signatures has 76 warnings across 25 files (mostly component emits/props and provider method overloads) currently hidden by lint --quiet.

---

## 2. Scope & Requirements

eslint.config.mjs and 25 affected TS/Vue files across packages/* and apps/showcase

---

## 3. Acceptance Criteria

- [x] Review and unify all 76 @typescript-eslint/unified-signatures warnings across 25 files without breaking public TypeScript API compatibility
- [x] Promote @typescript-eslint/unified-signatures to error in eslint.config.mjs
- [x] Verify npm run ai:check and npm run ai:test pass cleanly
