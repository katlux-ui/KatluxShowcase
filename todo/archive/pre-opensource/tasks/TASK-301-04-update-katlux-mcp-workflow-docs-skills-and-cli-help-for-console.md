# [TASK-301-04] Update @katlux/mcp-workflow docs, skills, and CLI help for console task management

- **Status**: `[x] CLOSED`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `pre-opensource`
- **Component / Package**: @katlux/mcp-workflow
- **Type**: `Documentation`
- **Parent Task**: `TASK-301`
- **Assignee**: Unassigned
- **Created At**: 2026-12-24T13:47:14.309Z
- **Updated**: 2026-12-24
- **Closed At**: 2026-12-24T21:34:07.323Z

---

## 1. Objective

Once the new task management state machine, CLI commands, and migration are implemented, documentation and skill guidance must stay in sync with the new behavior.

---

## 2. Scope & Requirements

- Update packages/katlux-mcp-workflow docs/README and affected .agents/skills/** files to reflect the new CLI commands and invariants.

---

## 3. Notes

Updated packages/katlux-mcp-workflow/README.md and .agents/skills/katlux-mcp/SKILL.md to document katlux-tasks CLI mutation/migration flags, parent/subtask sync, and criteria-to-status rules. Verified bin/katlux-tasks.mjs --help already matches. Ran `npm run build -w @katlux/mcp-workflow` (succeeded) and `npx vitest run packages/katlux-mcp-workflow/tests/` (8/8 test files, 47/47 tests passed).

---

## 4. Acceptance Criteria

- [x] @katlux/mcp-workflow README/docs and affected skill files document the new katlux-tasks CLI commands, parent/subtask sync, and criteria-to-status rules
- [x] Unit tests and package build/typecheck pass for @katlux/mcp-workflow
