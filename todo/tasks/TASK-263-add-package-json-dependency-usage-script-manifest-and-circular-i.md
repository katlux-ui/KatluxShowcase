# [TASK-263] Add package.json dependency usage, script manifest, and circular import analysis in @katlux/mcp-core

- **Status**: `[x] CLOSED`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `v0.6.0-alpha`
- **Component / Package**: `@katlux/mcp-core` (`packages/katlux-mcp-core/src/introspection/**`)
- **Type**: `Feature`
- **Assignee**: Unassigned
- **Created At**: 2026-12-16T20:39:04.321Z
- **Updated**: 2026-12-17
- **Closed At**: 2026-12-17T00:19:57.494Z

---

## 1. Objective

Although packages/katlux-mcp-core/src/introspection/scanner/fileClassifier.ts classifies package.json as kind="config", factExtractor.ts extracts zero facts from package.json. Core cannot answer which npm dependencies or package.json scripts exist, where an external dependency is used across the workspace, which dependencies are unused, or whether circular file imports exist.

---

## 2. Scope & Requirements

- Parse workspace package.json dependencies and scripts in packages/katlux-mcp-core/src/introspection/scanner/factExtractor.ts using safeJsonParse without accessing node_modules
- Link external import specifiers to package nodes and detect unused packages and circular file imports in packages/katlux-mcp-core/src/introspection/graph.ts and inspectProject.ts

---

## 3. Acceptance Criteria

- [x] Workspace package.json manifests (root and monorepo workspaces) are parsed into index facts capturing dependencies, devDependencies, peerDependencies, and npm script definitions without reading node_modules.
- [x] External package imports across workspace source files are linked to declared package.json dependencies so katlux_inspect_project reports every file consuming a given npm package.
- [x] Dependency diagnostics flag imported packages missing from package.json, declared dependencies with zero workspace imports, and circular file import chains.
- [x] Unit tests verify dependency usage mapping, npm script discovery, unused dependency detection, and circular import reporting.
