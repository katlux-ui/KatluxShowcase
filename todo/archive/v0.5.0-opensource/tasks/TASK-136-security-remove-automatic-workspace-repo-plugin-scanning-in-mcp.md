# [TASK-136] SECURITY: Remove automatic workspace/repo plugin scanning in mcp-core loader

- **Status**: `[x] CLOSED`
- **Priority**: `P0 (Critical)`
- **Target Milestone**: `v0.5.0-opensource`
- **Component / Package**: @katlux/mcp-core
- **Type**: `bug`
- **Assignee**: Unassigned
- **Created At**: 2026-11-26T01:42:20.548Z
- **Updated**: 2026-11-26
- **Closed At**: 2026-11-26T16:39:27.247Z

---

## 1. Objective

The MCP server automatically executes "plugin" code found in the repository it is opened in during startup.

- The plugin loader scans `node_modules/@katlux/mcp-*` in the working directory and, if `workspaces` is present in the root `package.json`, scans `packages/katlux-mcp-*` directories and imports their entry files.
- There is no allowlist or integrity check, entry paths can point outside the package directory, and loading happens before any client connects.
- Live test finding: In a minimal fake repo containing only `package.json` and `packages/katlux-mcp-docs/index.mjs`, the file's code executed on startup, wrote a file to disk, registered as a plugin, and appended its instruction text to the server's assistant instructions.
- Attack scenario: A developer who configured this server in their IDE via `katlux ai-init` opens an untrusted/malicious repository; the code executes with the developer's privileges without any tool being called. (Note: an existing test in `tests/pluginArchitecture.spec.ts:126` currently asserts this auto-loading as intended behavior.)

Affected Files:
- `katlux-mcp-core/src/plugin/loader.ts:31-98, 113`
- `katlux-mcp-core/src/index.ts:198`
- `katlux-mcp-core/tests/pluginArchitecture.spec.ts:126`

---

## 2. Scope & Requirements

@katlux/mcp-core plugin loader and startup

---

## 3. Acceptance Criteria

- [x] Remove automatic scanning of packages/katlux-mcp-* and working-directory node_modules/@katlux/mcp-* in katlux-mcp-core/src/plugin/loader.ts.
- [x] Only load plugins from the server's own installation or an explicit --plugin CLI flag.
- [x] Update katlux-mcp-core/tests/pluginArchitecture.spec.ts to reflect the secure plugin loading behavior.
