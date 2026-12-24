# [TASK-193-05] Clean up local machine links across 63 archived todo files

- **Status**: `[x] CLOSED`
- **Priority**: `P3 (Low)`
- **Target Milestone**: `v0.5.0-alpha`
- **Component / Package**: todo/archive
- **Type**: `Maintenance`
- **Parent Task**: `TASK-193`
- **Related Tasks**: None
- **Assignee**: Unassigned
- **Created At**: 2026-12-09T18:37:48.385Z
- **Updated**: 2026-12-11
- **Closed At**: 2026-12-11T00:03:58.156Z

---

## 1. Objective

63 archived files under todo/archive/ contain local machine file links that are not portable across environments.

---

## 2. Scope & Requirements

todo/archive/**

---

## 3. Acceptance Criteria

- [x] Locate all local machine links across archived files in todo/archive/
- [x] Replace local machine links with portable repository-relative references
- [x] Verify zero local machine file links remain in todo/archive/
