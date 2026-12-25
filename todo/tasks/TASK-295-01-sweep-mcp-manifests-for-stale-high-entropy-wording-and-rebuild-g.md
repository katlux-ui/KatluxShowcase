# [TASK-295-01] Sweep MCP manifests for stale high-entropy wording and rebuild generated data

- **Status**: `[ ] TODO`
- **Priority**: `P1 (High)`
- **Target Milestone**: `pre-opensource`
- **Component / Package**: MCP helper manifests (`packages/katlux-mcp-helper/scripts/manifests/**`)
- **Type**: `Documentation`
- **Parent Task**: `TASK-295`
- **Related Tasks**: None
- **Assignee**: Unassigned
- **Created At**: 2026-12-22T11:26:17.007Z
- **Updated**: 2026-12-25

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

Re-milestoned to pre-opensource (Batch C — Stale High-Entropy Wording Sweep; normalized from 'post opensource').

---

## 4. Acceptance Criteria

- [ ] Manifests contain no stale guidance for these fields.
- [ ] Generated MCP data rebuilt with the manifests build script and committed.
- [ ] Manifests match the showcase pages and skill files.
