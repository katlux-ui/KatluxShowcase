# Katlux Project Task Management Guidelines

This directory contains the project's **token-optimized, atomic task tracking system**, structured according to modern AI-assisted engineering and open-source industry standards.

---

## 1. Directory Structure

```
todo/
├── README.md                      # Task management guidelines and workflows (this file)
├── INDEX.md                       # Master single-table registry of active tasks, bugs, and debts
├── roadmap.md                     # High-level strategic release milestones & timeline
├── tasks/                         # Atomic task specification files (one file per active task)
│   ├── TASK-004-*.md
│   ├── TASK-020-*.md
│   ├── BUG-001-*.md
│   └── DEBT-004-*.md
└── archive/                       # Cold storage (ignored by AI during regular development)
    ├── completed-tasks/           # Completed individual task specs
    └── milestones/                # Historical milestone release archives
```

---

## 2. Token-Optimized AI Development Rules

1. **Check `todo/INDEX.md` First**: Agents should read `todo/INDEX.md` to identify task IDs, priorities, and file paths (~500 tokens).
2. **Read ONLY the Target Task File**: When implementing `[TASK-XXX]`, load only `todo/tasks/TASK-XXX-*.md` (~300 tokens). Never load entire backlogs.
3. **Never Scan `todo/archive/`**: Historical archives in `todo/archive/` should not be opened unless explicitly requested by the user.
4. **Move Architectural RFCs to `docs/rfcs/`**: Long technical research belongs in `docs/rfcs/`, not in daily task files.

---

## 3. Task Status Lifecycle

| Status Badge | State | Meaning |
| :--- | :--- | :--- |
| `[ ] TODO` / `[ ] OPEN` | Backlog / Ready | Defined and prioritized; ready for implementation |
| `[~] IN PROGRESS` | In Flight | Actively being developed on an isolated branch |
| `[x] DONE` / `[x] COMPLETED` | Completed | Implemented, unit tested, verified, and merged into `dev` |
| `[-] BLOCKED` | Blocked | Impeded by upstream dependency, RFC review, or technical blocker |

---

## 4. Priority Schema

- **`P0 (Urgent / Blocker)`**: Critical defects, broken test suites, core contract breaks, or release blockers.
- **`P1 (High)`**: Key milestone requirements, major component features, critical accessibility standards.
- **`P2 (Medium)`**: Regular feature additions, developer experience (DX) improvements, non-blocking visual refinements.
- **`P3 (Low)`**: Nice-to-have enhancements, minor refactoring, cosmetic polish, exploratory experiments.

---

## 5. Workflow: Completing a Task

When a task is verified and merged:
1. Update its status to `[x] DONE` in `todo/tasks/<filename>.md`.
2. Move the completed task file into `todo/archive/completed-tasks/<filename>.md`.
3. Update `todo/INDEX.md` moving the entry to the Cold Storage & Archives section.
