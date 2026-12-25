# [TASK-251] Add token-efficient git status and per-file commit diff to workflow MCP

- **Status**: `[ ] TODO`
- **Priority**: `P3 (Low)`
- **Target Milestone**: `post-opensource`
- **Component / Package**: `@katlux/mcp-workflow` (`packages/katlux-mcp-workflow/**`)
- **Type**: `Feature`
- **Assignee**: Unassigned
- **Created At**: 2026-12-13T15:31:20.430Z
- **Updated**: 2026-12-22

---

## 1. Objective

When verifying or reviewing completed tasks, AI agents cannot inspect which files were changed in the task's commit or view a targeted file diff without running raw git commands.

---

## 2. Scope & Requirements

- Add changed-files list (--name-status / --stat) for a task's commit via git log --follow on the task file in katlux_workflow_inspect.
- Add optional file-by-file git diff inspection for that commit to stay token-efficient.
- Optionally check git status or record changed files during katlux_workflow_task close/archive transitions without requiring task IDs in commit messages.

---

## 3. Acceptance Criteria

- [ ] katlux_workflow_inspect supports listing changed files for a completed/archived task's commit without dumping the full diff.
- [ ] katlux_workflow_inspect supports inspecting a single file's git diff for that commit.
- [ ] Works without requiring internal task IDs in commit messages (uses git log --follow on the task file path).
