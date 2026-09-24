# Katlux Project Task Management Guidelines

This directory contains the project's **version-controlled task tracking and backlog system**, structured according to modern software engineering and open-source industry standards.

---

## 1. Structure Overview

```
todo/
├── README.md                      # Task management standard, workflow, and guidelines (this file)
├── roadmap.md                     # High-level strategic release milestones & timeline
├── backlog.md                     # Actionable, prioritized task backlog
├── technical-debt.md              # Code health, performance, test coverage, and hygiene items
├── bugs.md                        # Active defect tracker and audit remediation log
└── completed/                     # Milestone completion archives
    ├── milestone-v0.1.1-alpha.md   # Archived tasks for v0.1.1-alpha
    └── milestone-v0.2.0-alpha.md   # Archived tasks for v0.2.0-alpha
```

---

## 2. Task Status Lifecycle

Each task in the backlog uses standard Markdown checkboxes with clear status indicators:

| Status Badge | State | Meaning |
| :--- | :--- | :--- |
| `[ ] TODO` | Backlog / Ready | Defined and prioritized; ready for implementation |
| `[~] IN PROGRESS` | In Flight | Actively being developed on an isolated branch |
| `[x] DONE` | Completed | Implemented, unit tested, verified, and merged into `dev` |
| `[-] BLOCKED` | Blocked | Impeded by upstream dependency, RFC review, or technical blocker |

---

## 3. Priority Schema

Tasks are labeled using standard engineering severity/priority tiers:

- **`P0 (Urgent / Blocker)`**: Critical defects, broken test suites, core contract breaks, or release blockers. Work begins immediately.
- **`P1 (High)`**: Key milestone requirements, major component features, critical accessibility standards.
- **`P2 (Medium)`**: Regular feature additions, developer experience (DX) improvements, non-blocking visual refinements.
- **`P3 (Low)`**: Nice-to-have enhancements, minor refactoring, cosmetic polish, exploratory experiments.

---

## 4. Standard Task Template

When creating a new task in `backlog.md` or `technical-debt.md`, use the following standard format:

```markdown
### [TASK-XXX] Short Descriptive Title
- **Status**: `[ ] TODO`
- **Priority**: `P1 (High)`
- **Target Milestone**: `v0.2.0-beta`
- **Component / Package**: `@katlux/toolkit` / `KCombobox`
- **Assignee**: Unassigned
- **Description**:
  Clear explanation of the problem, motivation, or requirement.
- **Acceptance Criteria**:
  - [ ] Acceptance criterion 1
  - [ ] Acceptance criterion 2
- **Technical Notes**:
  Key architectural constraints (e.g. strictly no inline styles, use CSS custom properties, use useKatluxI18n).
- **Verification**:
  - Command: `npm run test`
  - Showcase Page: `/components/combobox`
```

---

## 5. Git Branching & Commit Conventions

When picking up a task:

1. **Branch Naming**:
   - Features: `feat/TASK-XXX-short-title`
   - Bugfixes: `fix/TASK-XXX-short-title`
   - Documentation: `docs/TASK-XXX-short-title`
   - Technical Debt: `refactor/TASK-XXX-short-title`
2. **Commit Message Standard**:
   Follow Conventional Commits referencing the Task ID:
   ```bash
   feat(combobox): [TASK-101] add virtual pagination support
   test(combobox): [TASK-101] add virtual scrolling vitest unit tests
   ```
3. **Task State Progression**:
   - When branch is created: Change task status to `[~] IN PROGRESS`.
   - When PR is merged to `dev`: Change status to `[x] DONE` and update verification details.
   - At milestone cutoff: Move completed tasks to `todo/completed/milestone-<version>.md`.
