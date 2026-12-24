# [TASK-193-04] Strengthen the one task, one topic workflow gate beyond a size heuristic

- **Status**: `[x] CLOSED`
- **Priority**: `P3 (Low)`
- **Target Milestone**: `v0.5.0-alpha`
- **Component / Package**: @katlux/mcp-workflow
- **Type**: `Architecture`
- **Parent Task**: `TASK-193`
- **Related Tasks**: None
- **Assignee**: Unassigned
- **Created At**: 2026-12-09T18:37:48.213Z
- **Updated**: 2026-12-10
- **Closed At**: 2026-12-10T23:44:58.266Z

---

## 1. Objective

The "one task, one topic" workflow gate currently relies only on a size heuristic rather than detecting bundled concerns across unrelated subsystems.

---

## 2. Scope & Requirements

packages/katlux-mcp-workflow/** (or repo workflow gate scripts)

---

## 3. Acceptance Criteria

- [x] Audit the current "one task, one topic" gate implementation and identify heuristic gaps
- [x] Implement multi-concern / cross-subsystem detection beyond size-only checks
- [x] Add unit tests covering single-concern vs multi-concern task cases and verify npm run ai:check and npm run ai:test pass
