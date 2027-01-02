# [TASK-013-05] Document distributed cache providers in showcase docs, MCP manifests, and skills

- **Status**: `[ ] TODO`
- **Priority**: `P3 (Low)`
- **Target Milestone**: `post-opensource`
- **Component / Package**: `@katlux/providers` (`apps/showcase/pages/**`, `.agents/skills/**`)
- **Type**: `Documentation`
- **Parent Task**: `TASK-013`
- **Related Tasks**: TASK-013-02, TASK-013-03
- **Assignee**: Unassigned
- **Created At**: 2027-01-01T14:25:38.325Z

---

## 1. Objective

Once CRedisCache and CUnstorageCache are implemented, showcase documentation, MCP manifests, and skill files must be updated to document configuration, fallback behavior, and testing instructions.

---

## 2. Scope & Requirements

- Update showcase docs, MCP provider manifests (rebuild generated data), and katlux-providers skill files for CRedisCache and CUnstorageCache.

---

## 3. Acceptance Criteria

- [ ] Showcase cache documentation pages include Redis and Unstorage usage examples and fallback notes.
- [ ] MCP provider manifests are updated and rebuilt via npm --workspace=@katlux/mcp-helper run build:manifests.
- [ ] Relevant provider skill files under .agents/skills/katlux-providers/ are synced.
