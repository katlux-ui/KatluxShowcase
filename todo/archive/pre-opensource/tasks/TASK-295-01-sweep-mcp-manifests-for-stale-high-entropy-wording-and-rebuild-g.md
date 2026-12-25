# [TASK-295-01] Sweep MCP manifests for stale high-entropy wording and rebuild generated data

- **Status**: `[x] CLOSED`
- **Priority**: `P1 (High)`
- **Target Milestone**: `pre-opensource`
- **Component / Package**: MCP helper manifests (`packages/katlux-mcp-helper/scripts/manifests/**`)
- **Type**: `Documentation`
- **Parent Task**: `TASK-295`
- **Related Tasks**: None
- **Assignee**: Unassigned
- **Created At**: 2026-12-22T11:26:17.007Z
- **Updated**: 2026-12-25
- **Closed At**: 2026-12-25T15:17:58.173Z

---

## 1. Objective

MCP manifests and generated data may still describe national ID, document number or phone fields as safe for blind indexing.

---

## 2. Scope & Requirements

- Search manifests for such guidance and fix it.
- Rebuild generated data via `npm --workspace=@katlux/mcp-helper run build:manifests`.
- Keep consistent with showcase pages and skill files.

---

## 3. Notes

Audited all MCP manifests (`packages/katlux-mcp-helper/scripts/manifests/**`) and data files (`packages/katlux-mcp-helper/src/data/**`). Updated `providersManifest.mjs`, `encryption.manifest.json`, and `types.manifest.json` to explicitly warn against blind-indexing structured/bounded identifiers (national IDs, document numbers, SSNs, tax IDs, phone numbers) due to offline enumeration risk and to restrict blind indexing strictly to genuinely high-entropy unique identifiers. Rebuilt generated manifests via `npm --workspace=@katlux/mcp-helper run build:manifests`, added regression test in `packages/katlux-mcp-helper/tests/tools.spec.ts`, and verified `npm run ai:test` (527 files / 3902 tests passed) and `npm run ai:check` (13 monorepo targets, 0 errors).

---

## 4. Acceptance Criteria

- [x] Manifests contain no stale guidance for these fields.
- [x] Generated MCP data rebuilt with the manifests build script and committed.
- [x] Manifests match the showcase pages and skill files.
