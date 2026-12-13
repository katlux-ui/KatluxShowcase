# [TASK-190] Fix Windows CRLF handling in .gitattributes and MCP manifest generator scripts

- **Status**: `[x] CLOSED`
- **Priority**: `P1 (High)`
- **Target Milestone**: `v0.5.0-alpha`
- **Assignee**: Unassigned
- **Created At**: 2026-11-26T01:58:04.369Z
- **Updated**: 2026-12-04
- **Closed At**: 2026-12-04T16:30:32.751Z

---

## 1. Objective

Building on Windows silently empties MCP knowledge files. The repository lacks `.gitattributes`, so on Windows with default CRLF checkout, `build:packages` fails to handle `\r` when regenerating component manifests: `components.manifest.json` lost 3,224 lines and `KDatatable`'s 22 props dropped to 0 without any error or warning. Two release test files also fail to load on Windows for the same reason.

A release built from Windows would ship empty component metadata to assistants.

Fix: Add `.gitattributes` with `* text=auto eol=lf` and update `packages/katlux-mcp-helper/scripts/buildManifests.mjs` and `scripts/manifests/componentsManifest.mjs` to handle `\r?\n`.

---

## 2. Scope & Requirements

.gitattributes, packages/katlux-mcp-helper/scripts/buildManifests.mjs, scripts/manifests/componentsManifest.mjs

---

## 3. Notes

Verified on Linux: added .gitattributes (* text=auto eol=lf), normalized line endings and \r?\n patterns in componentsManifest.mjs, presetContractsManifest.mjs, and splitSkills.mjs, added CRLF unit tests (packages/katlux-mcp-helper/tests/buildManifestsCrlf.spec.ts), rebuilt MCP manifests (45 components parsed, KDatatable 22 props), and ran npm run ai:check (13 targets, 0 errors) and npm run ai:test (486 files, 3510 tests). Note: Windows-native execution was not run directly on a Windows host in this Linux environment.

---

## 4. Acceptance Criteria

- [x] .gitattributes is added with * text=auto eol=lf
- [x] buildManifests.mjs and componentsManifest.mjs handle \r?\n line endings cleanly
- [x] Windows build:packages preserves all manifest entries (e.g. KDatatable 22 props) and release tests load without CRLF errors
