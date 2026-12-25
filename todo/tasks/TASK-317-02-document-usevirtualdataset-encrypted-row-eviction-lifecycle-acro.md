# [TASK-317-02] Document useVirtualDataset encrypted row eviction lifecycle across showcase docs, skills, and MCP manifests

- **Status**: `[ ] TODO`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `post-opensource`
- **Component / Package**: docs (`apps/showcase/pages/**`, `packages/katlux-mcp-helper/**`, `.agents/skills/**`)
- **Type**: `Documentation`
- **Parent Task**: `TASK-317`
- **Related Tasks**: TASK-317-01
- **Assignee**: Unassigned
- **Created At**: 2026-12-25T22:44:15.281Z

---

## 1. Objective

After aligning `useVirtualDataset` row-delivery caching with `encryption.decryptedCache`, developers and AI agents reading showcase pages, MCP manifests, and skill files need accurate documentation on how `KDatatable`, `KDataIterator`, `KTree`, and `useVirtualDataset` manage decrypted rows in browser RAM across pagination, virtual scrolling, and multi-page row selection.

---

## 2. Scope & Requirements

- Update showcase documentation pages under `apps/showcase/pages/**` (`useVirtualDataset`, `IProviderEncryptionOptions`, and searchable encryption lifecycle sections) to document off-screen and page-switch decrypted row eviction and selection interaction.
- Update MCP helper manifests under `packages/katlux-mcp-helper/**` and rebuild generated MCP data via `npm --workspace=@katlux/mcp-helper run build:manifests`.
- Update skill files under `.agents/skills/katlux-providers/**` (`useVirtualDataset.md`, `encryption-searchable.md`, `encryption.md`).
- Do not mention internal task, bug, debt, or RFC IDs in any public documentation, manifest, or skill file.

---

## 3. Acceptance Criteria

- [ ] Showcase documentation pages (`useVirtualDataset` and encryption pages) accurately describe component-level decrypted row retention, eviction on page/window transitions when `decryptedCache` is false, and any selection retention behavior
- [ ] MCP helper manifests under `packages/katlux-mcp-helper/**` are updated with the component-level decrypted memory lifecycle and rebuilt via `npm --workspace=@katlux/mcp-helper run build:manifests`
- [ ] Skill files (`.agents/skills/katlux-providers/**`) reflect the synchronized `useVirtualDataset` and `AEncryptedClientProvider` memory lifecycle
- [ ] No internal task, bug, debt, or RFC IDs appear in any public documentation, manifest, or skill file, and `npm run ai:check` passes
