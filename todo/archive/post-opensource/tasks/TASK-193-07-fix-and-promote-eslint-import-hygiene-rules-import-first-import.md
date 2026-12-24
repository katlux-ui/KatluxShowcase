# [TASK-193-07] Fix and promote ESLint import-hygiene rules (import/first, import/no-duplicates, consistent-type-imports)

- **Status**: `[x] CLOSED`
- **Priority**: `P3 (Low)`
- **Target Milestone**: `v0.5.0-alpha`
- **Component / Package**: eslint
- **Type**: `Refactor`
- **Parent Task**: `TASK-193`
- **Related Tasks**: TASK-193-02
- **Assignee**: Unassigned
- **Created At**: 2026-12-09T20:52:03.676Z
- **Updated**: 2026-12-09
- **Closed At**: 2026-12-09T21:30:51.583Z

---

## 1. Objective

Three import-hygiene ESLint rules are currently suppressed at warning level in eslint.config.mjs: import/first (58 warnings across 14 files), import/no-duplicates (24 warnings across 11 files), and @typescript-eslint/consistent-type-imports (15 warnings across 15 TS/Vue files). Fixing and promoting them together keeps import ordering and type-only import semantics enforced without mixing unrelated refactors.

---

## 2. Scope & Requirements

eslint.config.mjs and affected TS/Vue/MJS files (~30 files across apps/showcase, packages/*, and tests/)

---

## 3. Acceptance Criteria

- [x] Fix all 58 import/first warnings across 14 files and promote import/first to error in eslint.config.mjs
- [x] Fix all 24 import/no-duplicates warnings across 11 files and promote import/no-duplicates to error in eslint.config.mjs
- [x] Fix all 15 @typescript-eslint/consistent-type-imports warnings across 15 TS/Vue files and promote the rule (scoped to TS/Vue files) to error in eslint.config.mjs
- [x] Verify npm run ai:check and npm run ai:test pass cleanly
