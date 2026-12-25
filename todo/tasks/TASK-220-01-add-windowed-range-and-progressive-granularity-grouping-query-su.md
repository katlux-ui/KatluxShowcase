# [TASK-220-01] Add windowed range and progressive granularity/grouping query support to DataProviders

- **Status**: `[ ] TODO`
- **Priority**: `P3 (Low)`
- **Target Milestone**: `v0.6.0-alpha`
- **Component / Package**: `@katlux/providers` (`packages/katlux-providers/**`)
- **Type**: `Feature`
- **Parent Task**: `TASK-220`
- **Assignee**: Unassigned
- **Created At**: 2026-11-27T02:39:10.688Z

---

## 1. Objective

DataProviders currently support paginated or full/chunked dataset retrieval, but lack a first-class windowed range + granularity/grouping query API needed for progressive detail loading when charts or Gantt views zoom in.

---

## 2. Scope & Requirements

- `packages/katlux-providers/services/DataProvider/**`
- `packages/katlux-providers/types/**`

---

## 3. Acceptance Criteria

- [ ] Define a standardized range/window + resolution/bucket granularity query contract on DataProviders (flat and tree, client and server).
- [ ] Support progressive detail fetching so zoomed-out queries return aggregated/grouped buckets and zoomed-in queries return finer-grained or raw records for the visible window.
- [ ] Add per-window/resolution caching and stale-request cancellation so rapid zoom/pan does not overwrite newer detail levels.
