# [TASK-297-03] Align KBarChart and KScatterChart maxZoom defaults in manifests and docs

- **Status**: `[ ] TODO`
- **Priority**: `P3 (Low)`
- **Target Milestone**: `post-opensource`
- **Component / Package**: `@katlux/mcp-helper`, `apps/showcase`, `.agents/skills/katlux-components`
- **Type**: `Cleanup`
- **Parent Task**: `TASK-297`
- **Related Tasks**: TASK-241
- **Assignee**: Unassigned
- **Created At**: 2026-12-22T23:14:40.719Z

---

## 1. Objective

Pre-existing drift: `maxZoom` defaults in `KBarChart` (`8`) and `KScatterChart` (`20`) source files do not match the `10` listed in their MCP manifests and skill docs.

---

## 2. Scope & Requirements

- `packages/katlux-mcp-helper/scripts/manifests/` — update `maxZoom` defaults for `KBarChart` (`8`) and `KScatterChart` (`20`) and rebuild generated manifests
- `apps/showcase/pages/blocks/charts/bar.vue` — verify and align documented `maxZoom` default if stale
- `apps/showcase/pages/blocks/charts/scatter.vue` — verify and align documented `maxZoom` default if stale
- `.agents/skills/katlux-components/components/KBarChart.md` — align `maxZoom` default to `8`
- `.agents/skills/katlux-components/components/KScatterChart.md` — align `maxZoom` default to `20`

---

## 3. Acceptance Criteria

- [ ] `KBarChart` (`maxZoom = 8`) and `KScatterChart` (`maxZoom = 20`) MCP manifests, showcase docs, and skill docs match source defaults
- [ ] `npm --workspace=@katlux/mcp-helper run build:manifests` and `npm run ai:check` pass
