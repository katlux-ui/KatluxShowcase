# [TASK-115] Resolve workflow doctor task ID collisions, stale refs, and unmatched BDD steps

- **Status**: `[x] CLOSED`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `v0.4.0-alpha`
- **Component / Package**: todo/tasks/**, tests/bdd/steps/**
- **Type**: `Maintenance`
- **Assignee**: Unassigned
- **Created At**: 2026-11-20T18:34:48.854Z
- **Updated**: 2026-11-20
- **Closed At**: 2026-11-20T19:11:44.425Z

---

## 1. Objective

Split from DEBT-052: `katlux_workflow_inspect({ action: "doctor" })` surfaces active task ID collisions (`TASK-009`, `TASK-010` vs archived `v0.2.0-alpha` tasks), a stale skill path in `TASK-013`, and 4 unmatched BDD feature steps across `charts.feature`, `cache-providers.feature`, and `request-providers.feature`.

---

## 2. Scope & Requirements

- Fix duplicate active task IDs (`TASK-009`, `TASK-010`) and update stale file references in `TASK-013`.
- Implement or align step definitions for the 4 unmatched BDD steps in `tests/bdd/steps/`.

---

## 3. Acceptance Criteria

- [x] Re-key active `TASK-009` (`KDrawer`) and `TASK-010` (`KColorPicker`) so they do not collide with archived `v0.2.0-alpha` task IDs.
- [x] Fix the stale `.agents/skills/katlux-providers/caching-tiers.md` reference in `TASK-013` to `.agents/skills/katlux-providers/providers/caching-tiers.md`.
- [x] Implement or align the 4 unmatched BDD steps in `docs/features/blocks/charts.feature`, `docs/features/providers/cache-providers.feature`, and `docs/features/providers/request-providers.feature` in `tests/bdd/steps/`.
