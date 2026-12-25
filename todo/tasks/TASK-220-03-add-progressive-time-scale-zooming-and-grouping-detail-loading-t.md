# [TASK-220-03] Add progressive time-scale zooming and grouping detail loading to Gantt

- **Status**: `[ ] TODO`
- **Priority**: `P3 (Low)`
- **Target Milestone**: `v0.6.0-alpha`
- **Component / Package**: `block-gantt` (`packages/katlux-block-gantt/**`)
- **Type**: `Feature`
- **Parent Task**: `TASK-220`
- **Assignee**: Unassigned
- **Created At**: 2026-11-27T02:39:12.530Z

---

## 1. Objective

Gantt timelines with large project schedules need time-range zooming and grouping so users see high-level rolled-up periods when zoomed out and progressively more detailed tasks/intervals as they zoom in.

---

## 2. Scope & Requirements

- Gantt timeline components and data composables
- Integration with `@katlux/providers` windowed/grouped queries

---

## 3. Acceptance Criteria

- [ ] Connect Gantt time-scale zoom/pan controls to windowed range + granularity queries on the backing DataProvider.
- [ ] Render grouped/rolled-up summary bars when zoomed out and fetch/expand finer-grained task details as the user zooms into narrower time windows.
- [ ] Handle loading states, debouncing, and stale-request cancellation during rapid Gantt zoom/scroll interactions.
