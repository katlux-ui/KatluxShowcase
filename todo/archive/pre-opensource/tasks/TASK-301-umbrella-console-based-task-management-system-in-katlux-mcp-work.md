# [TASK-301] Umbrella: Console-based task management system in @katlux/mcp-workflow

- **Status**: `[x] CLOSED`
- **Priority**: `P1 (High)`
- **Target Milestone**: `pre-opensource`
- **Component / Package**: @katlux/mcp-workflow
- **Type**: `Feature`
- **Assignee**: Unassigned
- **Created At**: 2026-12-24T13:47:07.357Z
- **Updated**: 2026-12-24
- **Closed At**: 2026-12-24T21:55:50.159Z

---

## 1. Objective

Turn @katlux/mcp-workflow and its katlux-tasks CLI into a git-native console task management system shared by humans and AI, with parent/subtask hierarchy syncing, strict acceptance-criteria-to-status invariants, and CLI mutation commands.

---

## 2. Scope & Requirements

- Split into 4 single-concern subtasks: (1) core schema & state machine, (2) katlux-tasks CLI commands, (3) existing-task migration/doctor, and (4) tests & docs sync.

---

## 3. Notes

All four subtasks (TASK-301-01, TASK-301-02, TASK-301-03, TASK-301-04) are completed and closed with all acceptance criteria verified. Umbrella task closed.

---

## 4. Subtasks

- [x] **TASK-301-01**: Add parent/subtask sync and criteria-to-status state machine in @katlux/mcp-workflow (`[x] CLOSED`)
- [x] **TASK-301-02**: Extend katlux-tasks CLI with hierarchy view and task mutation commands (`[x] CLOSED`)
- [x] **TASK-301-03**: Add idempotent migration command and backfill existing active tasks (`[x] CLOSED`)
- [x] **TASK-301-04**: Update @katlux/mcp-workflow docs, skills, and CLI help for console task management (`[x] CLOSED`)

---

## 5. Acceptance Criteria

- [x] Core schema & state machine supports parentId, ## Subtasks section sync, and strict criteria-to-status transitions with auto-close
- [x] katlux-tasks CLI displays parent/subtask hierarchy and exposes archive, milestone move, criteria toggle, status update, and opt-in check/test flags
- [x] Idempotent migration/doctor command backfills parentId and ## Subtasks sections on existing active tasks
- [x] Unit tests, package docs/README, and skill files updated and passing
