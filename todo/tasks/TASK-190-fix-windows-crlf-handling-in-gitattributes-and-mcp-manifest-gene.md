# [TASK-190] Fix Windows CRLF handling in .gitattributes and MCP manifest generator scripts

- **Status**: `[ ] TODO`
- **Priority**: `P1 (High)`
- **Target Milestone**: `v0.5.0-opensource`
- **Assignee**: Unassigned
- **Created At**: 2026-11-26T01:58:04.369Z
- **Updated**: 2026-11-26

---

## 1. Objective

Building on Windows silently empties MCP knowledge files. The repository lacks `.gitattributes`, so on Windows with default CRLF checkout, `build:packages` fails to handle `\r` when regenerating component manifests: `components.manifest.json` lost 3,224 lines and `KDatatable`'s 22 props dropped to 0 without any error or warning. Two release test files also fail to load on Windows for the same reason.

A release built from Windows would ship empty component metadata to assistants.

Fix: Add `.gitattributes` with `* text=auto eol=lf` and update `packages/katlux-mcp-helper/scripts/buildManifests.mjs` and `scripts/manifests/componentsManifest.mjs` to handle `\r?\n`.

---

## 2. Scope & Requirements

.gitattributes, packages/katlux-mcp-helper/scripts/buildManifests.mjs, scripts/manifests/componentsManifest.mjs

---

## 3. Acceptance Criteria

- [ ] .gitattributes is added with * text=auto eol=lf
- [ ] buildManifests.mjs and componentsManifest.mjs handle \r?\n line endings cleanly
- [ ] Windows build:packages preserves all manifest entries (e.g. KDatatable 22 props) and release tests load without CRLF errors
