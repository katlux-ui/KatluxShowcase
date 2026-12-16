# [TASK-259] Resolve workspace import aliases, auto-imported utils, and function call sites in @katlux/mcp-core

- **Status**: `[x] CLOSED`
- **Priority**: `P1 (High)`
- **Target Milestone**: `v0.6.0-alpha`
- **Component / Package**: `@katlux/mcp-core` (`packages/katlux-mcp-core/src/introspection/**`)
- **Type**: `Feature`
- **Related Tasks**: TASK-078
- **Assignee**: Unassigned
- **Created At**: 2026-12-16T20:39:03.565Z
- **Updated**: 2026-12-16
- **Closed At**: 2026-12-16T22:22:39.280Z

---

## 1. Objective

resolveImportSource in packages/katlux-mcp-core/src/introspection/scanner/factExtractor.ts returns undefined for framework/workspace aliases (#toolkit/*, tsconfig paths, monorepo workspace packages) and resolves ~/ relative to the repo root instead of Nuxt app roots (apps/<app>/). In addition, graph.ts only auto-links use* symbols in composables|stores (missing Nuxt auto-imported utils/**) and tracks file-level import specifiers without recording exact caller function/method call-site lines.

---

## 2. Scope & Requirements

- Extend import resolution in packages/katlux-mcp-core/src/introspection/scanner/factExtractor.ts to parse tsconfig.json paths, workspace package mappings, #* aliases, and Nuxt app-relative ~/ and @/ roots
- Index Nuxt auto-imported utils/** exports and function/method call-site line edges in packages/katlux-mcp-core/src/introspection/graph.ts

---

## 3. Acceptance Criteria

- [x] resolveImportSource in packages/katlux-mcp-core/src/introspection/scanner/factExtractor.ts resolves tsconfig.json paths, #* module aliases, workspace package names, and monorepo apps/<app>/ Nuxt ~/ and @/ aliases.
- [x] buildProjectGraph in packages/katlux-mcp-core/src/introspection/graph.ts indexes Nuxt auto-imported utils/** exports alongside composables/** and stores/**.
- [x] Function and class method call sites record exact caller-to-callee edges with [Lstart-Lend] line numbers for both cross-file and intra-file calls.
- [x] Unit tests verify alias imports, auto-imported utils, and function call-site line numbers appear accurately in katlux_inspect_project slice usedBy output.
