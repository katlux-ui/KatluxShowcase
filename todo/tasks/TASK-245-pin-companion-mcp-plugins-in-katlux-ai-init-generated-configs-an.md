# [TASK-245] Pin companion MCP plugins in katlux-ai-init generated configs and align setup docs

- **Status**: `[ ] TODO`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `v0.6.0-alpha`
- **Parent Task**: `TASK-250` (This task is a subtask of TASK-250.)
- **Component / Package**: `@katlux/toolkit` (`packages/katlux-toolkit/bin/ai-init.mjs`)
- **Type**: `Bugfix`
- **Assignee**: Unassigned
- **Created At**: 2026-12-13T14:52:54.428Z
- **Updated**: 2026-12-13

---

## 1. Objective

Generated IDE MCP configurations in `packages/katlux-toolkit/bin/ai-init.mjs:138-155` still pin only the core server package (`@katlux/mcp-core@${mcpVersion}`) without pinning companion official MCP plugins (`helper` / `workflow`). In addition, `apps/showcase/pages/mcp/setup.vue` still references unpinned `@alpha` tags and outdated automatic workspace plugin discovery claims that were removed for security.

---

## 2. Scope & Requirements

- Update `packages/katlux-toolkit/bin/ai-init.mjs` (`updateMcpConfig` and `resolvePackageVersions`) so generated IDE MCP configurations pin exact versions consistently across core and companion official plugins.
- Update `apps/showcase/pages/mcp/setup.vue` to reflect explicit plugin wiring and exact version pinning.
- Expand `tests/toolkit/ai-init.test.ts` to assert generated config pinning across core and companion plugins.

---

## 3. Acceptance Criteria

- [ ] katlux-ai-init generated IDE MCP configs pin companion official MCP plugins alongside core at matching exact versions rather than pinning only the core package.
- [ ] apps/showcase/pages/mcp/setup.vue removes stale automatic workspace plugin discovery claims and documents exact version pinning.
- [ ] Unit tests in tests/toolkit/ai-init.test.ts verify pinned version consistency across core and companion MCP plugins in generated IDE configs.
