# [TASK-193-09] Fix and promote TypeScript type-safety lint rules (no-empty-object-type, no-unsafe-function-type, no-dynamic-delete)

- **Status**: `[x] CLOSED`
- **Priority**: `P3 (Low)`
- **Target Milestone**: `v0.5.0-alpha`
- **Component / Package**: eslint
- **Type**: `Refactor`
- **Parent Task**: `TASK-193`
- **Related Tasks**: TASK-193-02
- **Assignee**: Unassigned
- **Created At**: 2026-12-09T20:52:04.042Z
- **Updated**: 2026-12-09
- **Closed At**: 2026-12-09T22:48:07.347Z

---

## 1. Objective

Three TypeScript type-safety rules are suppressed at warning level in eslint.config.mjs: @typescript-eslint/no-unsafe-function-type (7 warnings across 5 files), @typescript-eslint/no-empty-object-type (10 warnings across 8 files), and @typescript-eslint/no-dynamic-delete (27 warnings across 12 files).

---

## 2. Scope & Requirements

eslint.config.mjs and affected TS/Vue files across packages/*, apps/showcase, and tests/

---

## 3. Acceptance Criteria

- [x] Replace 7 @typescript-eslint/no-unsafe-function-type warnings across 5 files with explicit function signatures and promote the rule to error
- [x] Fix 10 @typescript-eslint/no-empty-object-type warnings across 8 files (replace {} with Record<string, unknown> or object/unknown as appropriate) and promote the rule to error
- [x] Review 27 @typescript-eslint/no-dynamic-delete warnings across 12 files (refactor to Map/Set or documented intentional exceptions) and promote or document the rule
- [x] Verify npm run ai:check and npm run ai:test pass cleanly
