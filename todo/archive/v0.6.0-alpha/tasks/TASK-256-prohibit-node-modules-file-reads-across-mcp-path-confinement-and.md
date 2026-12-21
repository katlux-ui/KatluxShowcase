# [TASK-256] Prohibit node_modules file reads across MCP path confinement and validation

- **Status**: `[x] CLOSED`
- **Priority**: `P1 (High)`
- **Target Milestone**: `v0.6.0-alpha`
- **Component / Package**: `@katlux/mcp-core` (`packages/katlux-mcp-core/**`)
- **Type**: `Security`
- **Assignee**: Unassigned
- **Created At**: 2026-12-16T20:39:03.001Z
- **Updated**: 2026-12-16

---

## 1. Objective

Although walkProjectWorkspace excludes node_modules during directory crawling, MCP tools still read workspace node_modules in four places: resolveExternalTypeDeclaration in packages/katlux-mcp-core/src/introspection/scanner/externalTypes.ts reads node_modules .d.ts and package.json files, resolveInstalledPackageVersion in packageGates.ts reads node_modules/<pkg>/package.json, katlux_validate_code in packages/katlux-mcp-helper/src/tools/validateCode.ts calls resolveExternalTypeDeclaration and accepts node_modules filePaths, and safeReadFile in pathConfinement.ts does not reject node_modules segments or symlinks resolving into node_modules. node_modules must be strictly off-limits to MCP.

---

## 2. Scope & Requirements

- Block node_modules path segments and symlink targets resolving into node_modules in packages/katlux-mcp-core/src/utils/pathConfinement.ts and WorkspaceFS
- Remove node_modules filesystem reads from packages/katlux-mcp-core/src/introspection/scanner/externalTypes.ts and packageGates.ts in favor of workspace package.json/lockfile version resolution
- Update packages/katlux-mcp-helper/src/tools/validateCode.ts to check deprecations from bundled Helper manifests without touching node_modules and add dual-case confinement tests

---

## 3. Acceptance Criteria

- [x] isDenylistedPath, safeReadFile, and WorkspaceFS in packages/katlux-mcp-core/src/utils/pathConfinement.ts reject any path containing a node_modules segment or symlink resolving inside node_modules.
- [x] resolveExternalTypeDeclaration in externalTypes.ts and resolveInstalledPackageVersion in packageGates.ts no longer read files inside workspace node_modules, resolving package versions solely from workspace package.json or lockfiles.
- [x] katlux_validate_code in packages/katlux-mcp-helper/src/tools/validateCode.ts validates imports and deprecations exclusively from bundled manifests and workspace source files, rejecting filePath targets inside node_modules.
- [x] Positive and negative unit tests verify that direct paths and symlinks into node_modules are blocked across Core and Helper tools while workspace file inspection passes cleanly.
