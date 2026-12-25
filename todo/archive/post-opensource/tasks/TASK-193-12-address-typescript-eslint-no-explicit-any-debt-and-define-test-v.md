# [TASK-193-12] Address @typescript-eslint/no-explicit-any debt and define test vs runtime lint policy

- **Status**: `[x] CLOSED`
- **Priority**: `P3 (Low)`
- **Target Milestone**: `v0.5.0-alpha`
- **Component / Package**: eslint
- **Type**: `Refactor`
- **Parent Task**: `TASK-193`
- **Related Tasks**: TASK-193-02
- **Assignee**: Unassigned
- **Created At**: 2026-12-09T20:52:04.611Z
- **Updated**: 2026-12-10
- **Closed At**: 2026-12-10T22:47:27.336Z

---

## 1. Objective

@typescript-eslint/no-explicit-any currently emits 5,216 warnings across 558 files (1,904 across 192 runtime files, 240 across 44 showcase files, and 3,072 across 322 test files) and is hidden by lint --quiet. Because workspace-wide remediation spans 558 files, this task focuses on defining the explicit eslint.config.mjs test-vs-runtime policy and enforcing error on already-clean and tiny runtime packages, while delegating remaining runtime packages and apps/showcase to subtasks TASK-193-13 through TASK-193-29.

---

## 2. Scope & Requirements

eslint.config.mjs, test-layer overrides (tests/** and **/tests/**), and small/clean runtime packages (packages/katlux-mcp-workflow/src, packages/katlux-preset-dark/src, packages/katlux-block-ecommerce/src)

---

## 3. Notes

Split per One Task = One Concern into focused subtasks TASK-193-13 through TASK-193-29 covering all runtime packages and apps/showcase. Test files (tests/** and **/tests/**, ~3,072 warnings across 322 files) are governed by the explicit test-layer policy defined in this task.

---

## 4. Acceptance Criteria

- [x] Define explicit policy in eslint.config.mjs for @typescript-eslint/no-explicit-any (e.g. enforce error in runtime package src/ vs allow/warn in tests/ or phase per-package cleanup)
- [x] Replace unintended any usages in scoped runtime packages without breaking public generic signatures
- [x] Verify npm run ai:check and npm run ai:test pass cleanly
