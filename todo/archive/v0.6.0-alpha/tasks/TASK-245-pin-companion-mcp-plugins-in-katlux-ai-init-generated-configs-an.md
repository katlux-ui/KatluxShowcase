# [TASK-245] Pin companion MCP plugins in katlux-ai-init generated configs and align setup docs

- **Status**: `[x] CLOSED`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `v0.6.0-alpha`
- **Component / Package**: `@katlux/toolkit` (`packages/katlux-toolkit/bin/ai-init.mjs`)
- **Type**: `Bugfix`
- **Assignee**: Unassigned
- **Created At**: 2026-12-13T14:52:54.428Z
- **Updated**: 2026-12-18
- **Closed At**: 2026-12-18T13:11:08.075Z

---

## 1. Objective

Generated IDE MCP configurations in packages/katlux-toolkit/bin/ai-init.mjs:138-155 spawn `npx -y @katlux/mcp-core@${mcpVersion}` without co-installing or passing companion official plugins (`helper` / `workflow`). Because `npx` creates an isolated temporary cache containing only `@katlux/mcp-core` and the host blocks loading plugins from workspace `cwd/node_modules`, the `helper` plugin silently fails to mount in consumer IDE sessions. In addition, apps/showcase/pages/mcp/setup.vue and apps/showcase/pages/index.vue still contain unpinned `@alpha`, legacy monolithic MCP package names, or outdated automatic workspace discovery examples.

---

## 2. Scope & Requirements

- Update packages/katlux-toolkit/bin/ai-init.mjs (updateMcpConfig and resolvePackageVersions) so generated IDE MCP configurations co-install and pin companion official plugins alongside @katlux/mcp-core so helper tools load reliably in consumer projects.
- Update apps/showcase/pages/mcp/setup.vue and apps/showcase/pages/index.vue to replace legacy monolithic MCP package references and stale workspace auto-discovery claims with accurate pinned configurations.
- Expand tests/toolkit/ai-init.test.ts to assert generated config pinning and companion plugin wiring across IDE formats.

---

## 3. Acceptance Criteria

- [x] katlux-ai-init generated IDE MCP configs pin companion official MCP plugins alongside core at matching exact versions rather than pinning only the core package.
- [x] apps/showcase/pages/mcp/setup.vue removes stale automatic workspace plugin discovery claims and documents exact version pinning.
- [x] Unit tests in tests/toolkit/ai-init.test.ts verify pinned version consistency across core and companion MCP plugins in generated IDE configs.
