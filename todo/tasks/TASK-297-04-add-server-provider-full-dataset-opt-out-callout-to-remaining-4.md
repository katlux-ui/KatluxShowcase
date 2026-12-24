# [TASK-297-04] Add Server Provider Full-Dataset & Opt-Out callout to remaining 4 chart skill docs

- **Status**: `[ ] TODO`
- **Priority**: `P3 (Low)`
- **Target Milestone**: `post-opensource`
- **Component / Package**: `.agents/skills/katlux-components`
- **Type**: `Cleanup`
- **Parent Task**: `TASK-297`
- **Related Tasks**: TASK-241
- **Assignee**: Unassigned
- **Created At**: 2026-12-22T23:14:44.700Z

---

## 1. Objective

Only `KLineChart` and `KScatterChart` skill docs include the extra `Server Provider Full-Dataset & Opt-Out` callout block; the other 4 chart skill docs only have the `fetchAll`, `@error`, and `#error` API table rows.

---

## 2. Scope & Requirements

- `.agents/skills/katlux-components/components/KAreaChart.md` — add `Server Provider Full-Dataset & Opt-Out` callout block
- `.agents/skills/katlux-components/components/KBarChart.md` — add `Server Provider Full-Dataset & Opt-Out` callout block
- `.agents/skills/katlux-components/components/KHeatMap.md` — add `Server Provider Full-Dataset & Opt-Out` callout block
- `.agents/skills/katlux-components/components/KPieChart.md` — add `Server Provider Full-Dataset & Opt-Out` callout block

---

## 3. Acceptance Criteria

- [ ] `KAreaChart.md`, `KBarChart.md`, `KHeatMap.md`, and `KPieChart.md` include the `Server Provider Full-Dataset & Opt-Out` callout block matching `KLineChart` and `KScatterChart` skill docs
