# [TASK-193-08] Fix and promote ESLint control-flow, regex, and prefer-const rules

- **Status**: `[x] CLOSED`
- **Priority**: `P3 (Low)`
- **Target Milestone**: `v0.5.0-alpha`
- **Component / Package**: eslint
- **Type**: `Refactor`
- **Parent Task**: `TASK-193`
- **Related Tasks**: TASK-193-02
- **Assignee**: Unassigned
- **Created At**: 2026-12-09T20:52:03.863Z
- **Updated**: 2026-12-09
- **Closed At**: 2026-12-09T22:16:26.640Z

---

## 1. Objective

Four control-flow and regex/variable hygiene rules are suppressed at warning level in eslint.config.mjs: no-empty (49 warnings across 20 files), prefer-const (20 warnings across 15 files), no-useless-escape (34 warnings across 10 files), and no-control-regex (8 warnings across 6 files). Resolving these fixes silent empty catch/branch blocks and regex escape bugs.

---

## 2. Scope & Requirements

eslint.config.mjs and affected source/test/script files across apps/showcase, packages/*, and tests/

---

## 3. Acceptance Criteria

- [x] Review and fix all 49 no-empty warnings across 20 files (or add explicit empty-block comments where intentional) and promote no-empty to error
- [x] Fix all 20 prefer-const warnings across 15 files and promote prefer-const to error
- [x] Fix all 34 no-useless-escape warnings across 10 files and promote no-useless-escape to error
- [x] Review all 8 no-control-regex warnings across 6 files (fix unintended escapes or add targeted eslint-disable comments with justification for ANSI/control-char regexes) and promote no-control-regex to error
- [x] Verify npm run ai:check and npm run ai:test pass cleanly
