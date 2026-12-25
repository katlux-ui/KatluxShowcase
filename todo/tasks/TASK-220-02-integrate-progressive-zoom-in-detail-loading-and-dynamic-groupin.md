# [TASK-220-02] Integrate progressive zoom-in detail loading and dynamic grouping into block-charts

- **Status**: `[ ] TODO`
- **Priority**: `P3 (Low)`
- **Target Milestone**: `v0.6.0-alpha`
- **Component / Package**: `block-charts` (`packages/katlux-block-charts/**`)
- **Type**: `Feature`
- **Parent Task**: `TASK-220`
- **Assignee**: Unassigned
- **Created At**: 2026-11-27T02:39:11.623Z

---

## 1. Objective

Zoomable charts currently operate over the full downloaded dataset. When dealing with very large series, charts should support dynamic grouping when zoomed out and fetch progressively more detailed data from the DataProvider as the user zooms in.

---

## 2. Scope & Requirements

- `packages/katlux-block-charts/src/runtime/composables/useChartData.ts`
- `packages/katlux-block-charts/src/runtime/components/**`

---

## 3. Acceptance Criteria

- [ ] Connect chart zoom/pan state (zoom-change, pan-change) in useChartData to request higher-resolution windowed/grouped data from DataProviders as the user zooms in.
- [ ] Provide smooth fallback/transition between coarse grouped data and newly fetched detailed data without UI flicker or stale overwrites.
- [ ] Expose optional grouping/zoom-resolution configuration props on zoomable chart components (KLineChart, KAreaChart, KBarChart, KScatterChart).
