# [TASK-182-02] Deprecate legacy @katlux/mcp on npm and align katlux-ai-init version pinning

- **Status**: `[x] CLOSED`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `v0.5.0-alpha`
- **Component / Package**: @katlux/toolkit & @katlux/mcp-*
- **Type**: `Bugfix`
- **Parent Task**: `TASK-182`
- **Related Tasks**: TASK-187
- **Assignee**: Unassigned
- **Created At**: 2026-11-26T13:59:12.818Z

---

## 1. Objective

Two open-source packaging and CLI bootstrap issues were bundled in TASK-182:\n1. The legacy pre-split `@katlux/mcp` package is still not marked deprecated on npm, risking installation of unhardened legacy versions.\n2. `katlux-ai-init` generated MCP configs pin mismatched versions (`alpha.27` while `latest` on split packages is `alpha.26`) and only pin core without aligning companion plugins.

---

## 2. Scope & Requirements

- Document/script npm deprecation for legacy `@katlux/mcp` in release workflow.
- Update `katlux-ai-init` MCP config generator in `@katlux/toolkit` so pinned package versions match across core and plugins.

---

## 3. Acceptance Criteria

- [x] Deprecate legacy @katlux/mcp package on npm with a clear message directing users to @katlux/mcp-core.
- [x] Align katlux-ai-init generated MCP config version pinning across @katlux/mcp-core and official plugins with published versions.
- [x] Add unit tests verifying generated MCP configuration version consistency across packages.
