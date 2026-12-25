# [TASK-303-03] Document subtree-level unselectedRows exclusions in showcase docs, MCP manifests, and skills

- **Status**: `[ ] TODO`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `post-opensource`
- **Component / Package**: `@katlux/mcp-helper` & showcase docs/skills
- **Type**: `Documentation`
- **Parent Task**: `TASK-303`
- **Related Tasks**: TASK-303-01, TASK-303-02
- **Assignee**: Unassigned
- **Created At**: 2026-12-25T00:16:21.142Z

---

## 1. Objective

After implementing subtree-level `unselectedRows` exclusions, showcase documentation, MCP manifests, and skills must be synchronized with the new selection/exclusion contract (without mentioning internal task IDs).

---

## 2. Scope & Requirements

- `apps/showcase/pages/**`: Document subtree-level `unselectedRows` exclusions for tree selection and bulk actions.
- `packages/katlux-mcp-helper/scripts/manifests/**`: Update affected component/composable manifests and rebuild generated MCP data.
- `.agents/skills/**`: Sync affected skill guidance.

---

## 3. Acceptance Criteria

- [ ] Showcase documentation pages document the subtree-level `unselectedRows` exclusion contract for tree selection and bulk actions.
- [ ] Affected MCP manifests in `packages/katlux-mcp-helper/scripts/manifests/**` are updated and rebuilt (`build:manifests`).
- [ ] Affected skill files under `.agents/skills/**` are updated to match the new contract.
