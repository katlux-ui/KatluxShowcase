# [TASK-295-02] Sweep skill files for stale high-entropy wording

- **Status**: `[x] CLOSED`
- **Priority**: `P1 (High)`
- **Target Milestone**: `pre-opensource`
- **Component / Package**: Skill files (`.agents/skills/**`)
- **Type**: `Documentation`
- **Parent Task**: `TASK-295`
- **Related Tasks**: None
- **Assignee**: Unassigned
- **Created At**: 2026-12-22T11:26:17.192Z
- **Updated**: 2026-12-25
- **Closed At**: 2026-12-25T15:24:04.200Z

---

## 1. Objective

Skill files may still describe national ID, document number or phone fields as high-entropy or safe for blind indexing.

---

## 2. Scope & Requirements

- Search skill files for such guidance and fix it.
- Keep consistent with showcase pages and MCP manifests.

---

## 3. Notes

Audited `.agents/skills/**` via `katlux_inspect_project` and updated all three encryption skill files (`encryption-field-level.md`, `encryption-searchable.md`, `encryption-threat-model.md`): replaced the `blindIndexFields: ['ssn']` / `trigramFields: ['creditCard']` example in `encryption-field-level.md` with `email` / `fullName`, and aligned warning/matrix text across all three files to explicitly include national IDs, document numbers, SSNs, tax IDs, and phone numbers consistently with `packages/katlux-mcp-helper/src/data/encryption.manifest.json` and the showcase encryption docs. Docs-only change; no code or manifest build required.

---

## 4. Acceptance Criteria

- [x] Skill files contain no stale guidance for these fields.
- [x] Skill files match the showcase pages and MCP manifests.
