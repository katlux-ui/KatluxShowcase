# [TASK-297] Umbrella: Chart error-state follow-ups and doc parity

- **Status**: `[ ] TODO`
- **Priority**: `P3 (Low)`
- **Target Milestone**: `post-opensource`
- **Component / Package**: `@katlux/block-charts` (`packages/katlux-block-charts/**`)
- **Type**: `Cleanup`
- **Related Tasks**: TASK-241
- **Assignee**: Unassigned
- **Created At**: 2026-12-22T23:14:22.307Z

---

## 1. Objective

Track minor non-blocking follow-up observations identified while verifying chart error-state handling across all 6 chart components (`KAreaChart`, `KBarChart`, `KHeatMap`, `KLineChart`, `KPieChart`, `KScatterChart`). Split into subtasks for runtime guards/tests and manifest/doc parity.

---

## 2. Scope & Requirements

- Subtask 1: Runtime `onMouseMove` error guards across all 6 chart components and non-`fetchAll` `provider.error` integration tests in `@katlux/block-charts`
- Subtask 2: Align `maxZoom` defaults for `KBarChart` (`8`) and `KScatterChart` (`20`) and harmonize the `Server Provider Full-Dataset & Opt-Out` callout across MCP manifests, showcase docs, and chart skill docs

---

## 3. Acceptance Criteria

- [ ] Chart `onMouseMove` error-state guards and non-`fetchAll` `provider.error` integration tests are implemented and passing
- [ ] `KBarChart` (`maxZoom = 8`) and `KScatterChart` (`maxZoom = 20`) defaults and the server provider full-dataset & opt-out callout are consistent across MCP manifests, showcase docs, and chart skill docs
