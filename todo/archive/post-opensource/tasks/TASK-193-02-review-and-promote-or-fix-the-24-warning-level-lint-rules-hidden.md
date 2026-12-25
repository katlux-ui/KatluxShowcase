# [TASK-193-02] Fix ESLint config scoping bugs and promote low-volume correctness lint rules (Phase 1 of 24-rule audit)

- **Status**: `[x] CLOSED`
- **Priority**: `P3 (Low)`
- **Target Milestone**: `v0.5.0-alpha`
- **Component / Package**: eslint
- **Type**: `Refactor`
- **Parent Task**: `TASK-193`
- **Related Tasks**: TASK-193-07, TASK-193-08, TASK-193-09, TASK-193-10, TASK-193-11, TASK-193-12
- **Assignee**: Unassigned
- **Created At**: 2026-12-09T18:37:47.840Z
- **Updated**: 2026-12-09
- **Closed At**: 2026-12-09T21:09:25.952Z

---

## 1. Objective

24 ESLint rules are configured at warning level in eslint.config.mjs and hidden by lint --quiet. Full audit showed 560+ files affected across unrelated concerns, so the work was split into focused tasks. This task (Phase 1) fixes the two ESLint config scoping bugs (no-unused-vars firing 2,364 false positives on TS/Vue; @typescript-eslint/consistent-type-imports crashing on .mjs when --quiet is omitted), documents the @typescript-eslint/no-extraneous-class exception for C* static facade classes, and fixes/promotes the 9 low-volume correctness rules (0-3 files each).

---

## 2. Scope & Requirements

eslint.config.mjs and ~10 affected files for the 9 low-volume correctness rules

---

## 3. Notes

Split from the original 24-rule sweep (which spanned 560+ files). Remaining rules were extracted into single-concern follow-up tasks: TASK-193-07 (import hygiene), TASK-193-08 (control-flow/regex/prefer-const), TASK-193-09 (type-safety/dynamic-delete), TASK-193-10 (unified-signatures), TASK-193-11 (no-unused-vars), and TASK-193-12 (no-explicit-any).

---

## 4. Acceptance Criteria

- [x] List and review all 24 warning-level ESLint rules suppressed by lint --quiet
- [x] Fix violations and promote appropriate rules (including no-unused-vars, no-empty, vue/no-dupe-keys) to error or document intentional exceptions
- [x] Verify npm run ai:check and npm run ai:test pass cleanly
