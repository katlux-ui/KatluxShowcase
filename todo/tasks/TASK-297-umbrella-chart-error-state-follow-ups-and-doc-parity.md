# [TASK-297] Umbrella: Chart error-state follow-ups and doc parity

- **Status**: `[ ] TODO`
- **Priority**: `P3 (Low)`
- **Target Milestone**: `post-opensource`
- **Component / Package**: `@katlux/block-charts` (`packages/katlux-block-charts/**`)
- **Type**: `Cleanup`
- **Related Tasks**: TASK-241
- **Assignee**: Unassigned
- **Created At**: 2026-12-22T23:14:22.307Z
- **Updated**: 2026-12-24

---

## 1. Objective

Track minor non-blocking follow-up observations identified while verifying chart error-state handling across all 6 chart components (`KAreaChart`, `KBarChart`, `KHeatMap`, `KLineChart`, `KPieChart`, `KScatterChart`). Split into subtasks for runtime guards/tests and manifest/doc parity.

---

## 2. Scope & Requirements

- Subtask 1: Runtime `onMouseMove` error guards across all 6 chart components and non-`fetchAll` `provider.error` integration tests in `@katlux/block-charts`
- Subtask 2: Align `maxZoom` defaults for `KBarChart` (`8`) and `KScatterChart` (`20`) and harmonize the `Server Provider Full-Dataset & Opt-Out` callout across MCP manifests, showcase docs, and chart skill docs

---

## 3. Subtasks

- [x] **TASK-297-01**: Early-return in chart onMouseMove handlers when dataError is set (`[x] CLOSED`)
- [x] **TASK-297-02**: Add non-fetchAll provider.error integration tests for all 6 chart components (`[x] CLOSED`)
- [x] **TASK-297-03**: Align KBarChart and KScatterChart maxZoom defaults in manifests and docs (`[x] CLOSED`)
- [x] **TASK-297-04**: Add Server Provider Full-Dataset & Opt-Out callout to remaining 4 chart skill docs (`[x] CLOSED`)

---

## 4. Acceptance Criteria

- [ ] Chart `onMouseMove` error-state guards and non-`fetchAll` `provider.error` integration tests are implemented and passing
- [ ] `KBarChart` (`maxZoom = 8`) and `KScatterChart` (`maxZoom = 20`) defaults and the server provider full-dataset & opt-out callout are consistent across MCP manifests, showcase docs, and chart skill docs
