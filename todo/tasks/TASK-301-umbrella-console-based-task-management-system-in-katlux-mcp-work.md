# [TASK-301] Umbrella: Console-based task management system in @katlux/mcp-workflow

- **Status**: `[ ] TODO`
- **Priority**: `P1 (High)`
- **Target Milestone**: `pre-opensource`
- **Component / Package**: @katlux/mcp-workflow
- **Type**: `Feature`
- **Assignee**: Unassigned
- **Created At**: 2026-12-24T13:47:07.357Z

---

## 1. Objective

Turn @katlux/mcp-workflow and its katlux-tasks CLI into a git-native console task management system shared by humans and AI, with parent/subtask hierarchy syncing, strict acceptance-criteria-to-status invariants, and CLI mutation commands.

---

## 2. Scope & Requirements

- Split into 4 single-concern subtasks: (1) core schema & state machine, (2) katlux-tasks CLI commands, (3) existing-task migration/doctor, and (4) tests & docs sync.

---

## 3. Acceptance Criteria

- [ ] Core schema & state machine supports parentId, ## Subtasks section sync, and strict criteria-to-status transitions with auto-close
- [ ] katlux-tasks CLI displays parent/subtask hierarchy and exposes archive, milestone move, criteria toggle, status update, and opt-in check/test flags
- [ ] Idempotent migration/doctor command backfills parentId and ## Subtasks sections on existing active tasks
- [ ] Unit tests, package docs/README, and skill files updated and passing
