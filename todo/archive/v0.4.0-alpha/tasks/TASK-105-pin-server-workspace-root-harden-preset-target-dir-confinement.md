# [TASK-105] Pin Server Workspace Root & Harden Preset Target Dir Confinement

- **Status**: `[x] CLOSED`
- **Priority**: `P0 (Critical)`
- **Target Milestone**: `v0.4.0-alpha`
- **Component / Package**: @katlux/mcp-core, @katlux/mcp-helper
- **Type**: `BUG`
- **Assignee**: Unassigned
- **Updated**: 2026-11-19

---

## 1. Objective

BUG-112 (Part 1/4): assertSafeWorkspace in packages/katlux-mcp-core/src/utils/pathConfinement.ts:350-357 still unconditionally accepts any path under os.tmpdir() in production. A prompt-injected assistant can pass cwd: "/tmp/other-project" to read/write files in /tmp outside the project root. Furthermore, createServer({ cwd }) / startServer({ cwd }) (packages/katlux-mcp-core/src/index.ts:46-47, 96) does not update the pinned server root or pass hostCtx.cwd to handleInspectProject or dispatchHelperTool (packages/katlux-mcp-helper/src/index.ts:15-26). In createPreset.ts:101-112 and scaffoldPresetComponent.ts:190-240, customTargetDir / targetPresetDir is only checked with lexical isDescendantOf(resolvedCwd, targetDir) without assertNotUncPath or canonical realpathSync verification of existing parent directories.

---

## 2. Scope & Requirements

- Pin server workspace root strictly in packages/katlux-mcp-core/src/utils/pathConfinement.ts (pinServerRoot, getPinnedServerRoot, remove unconditional os.tmpdir() from assertSafeWorkspace).
- Forward hostCtx.cwd in packages/katlux-mcp-core/src/index.ts and packages/katlux-mcp-helper/src/index.ts.
- Enforce assertNotUncPath + canonical ancestor realpathSync (toCanonical) checks in createPreset.ts and scaffoldPresetComponent.ts.

---

## 3. Acceptance Criteria

- [x] In packages/katlux-mcp-core/src/utils/pathConfinement.ts, remove the unconditional os.tmpdir() allowance (isDescendantOf(canonicalTmp, canonicalTarget)) from assertSafeWorkspace, add an explicit server-root pinning helper (pinServerRoot(cwd) / getPinnedServerRoot(), plus a test-only helper for temporary test workspaces), and wire createServer / startServer in packages/katlux-mcp-core/src/index.ts and dispatchHelperTool in packages/katlux-mcp-helper/src/index.ts to pin and forward the startup workspace root (hostCtx.cwd) so every cwd outside the pinned root is rejected.
- [x] In packages/katlux-mcp-helper/src/tools/createPreset.ts (createPresetEngine) and packages/katlux-mcp-helper/src/tools/scaffoldPresetComponent.ts, call assertNotUncPath on customTargetDir / targetPresetDir before resolve() and validate canonical realpathSync (toCanonical) of the deepest existing ancestor directory against toCanonical(resolvedCwd) so symlinks inside the workspace cannot redirect file writes outside the pinned workspace root.
