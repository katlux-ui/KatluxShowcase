# [TASK-220] Add progressive zoom, grouping, and windowed detail fetching for Charts, Gantt, and DataProviders

- **Status**: `[ ] TODO`
- **Priority**: `P3 (Low)`
- **Target Milestone**: `v0.6.0-alpha`
- **Component / Package**: `@katlux/providers`, `block-charts`, `block-gantt`
- **Type**: `Feature`
- **Assignee**: Unassigned
- **Created At**: 2026-11-27T02:38:49.026Z

---

## 1. Objective

Charts and Gantt currently rely on full-dataset downloads (with optional chunked downloading or manual grouping on data providers). For large datasets, we want a progressive zooming and grouping capability across DataProviders, Charts, and Gantt where coarse grouped/aggregated data is shown when zoomed out and progressively more detailed data is fetched/rendered as the user zooms in.

---

## 2. Scope & Requirements

- `@katlux/providers`: range/windowed queries, granularity/bucket grouping API, and zoom-level caching
- `block-charts`: interactive zoom/pan controls and progressive detail fetching via `useChartData`
- Gantt component(s): time-scale zoom/pan and progressive detail loading from DataProviders

---

## 3. Notes

Deferred for later implementation. Today charts download the full dataset (with chunked download and manual grouping available on data providers). This feature will introduce progressive detail on zoom-in across data providers, charts, and Gantt.

---

## 4. Subtasks

- [ ] **TASK-220-01**: Add windowed range and progressive granularity/grouping query support to DataProviders (`[ ] TODO`)
- [ ] **TASK-220-02**: Integrate progressive zoom-in detail loading and dynamic grouping into block-charts (`[ ] TODO`)
- [ ] **TASK-220-03**: Add progressive time-scale zooming and grouping detail loading to Gantt (`[ ] TODO`)

---

## 5. Acceptance Criteria

- [ ] Design and implement windowed range + granularity/grouping query support in DataProviders (server and client) so consumers can request coarse aggregated buckets when zoomed out and finer-grained data when zoomed in.
- [ ] Integrate progressive zoom/pan and dynamic grouping into block-charts components and useChartData so zooming in fetches or reveals higher-resolution data seamlessly.
- [ ] Integrate progressive zoom/pan and time-granularity grouping into Gantt components so zooming in loads finer-grained schedule/task details on demand.
- [ ] Add caching, debouncing, and stale-request cancellation for zoom-level transitions across DataProviders, Charts, and Gantt.
