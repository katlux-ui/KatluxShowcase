# [TASK-295-03] Sweep showcase pages and examples for stale high-entropy wording

- **Status**: `[x] CLOSED`
- **Priority**: `P1 (High)`
- **Target Milestone**: `pre-opensource`
- **Component / Package**: Showcase documentation pages (`apps/showcase/pages/**`)
- **Type**: `Documentation`
- **Parent Task**: `TASK-295`
- **Related Tasks**: None
- **Assignee**: Unassigned
- **Created At**: 2026-12-22T11:26:21.950Z
- **Updated**: 2026-12-25
- **Closed At**: 2026-12-25T15:27:16.415Z

---

## 1. Objective

Showcase pages other than the blind-index page were not checked for stale guidance about national ID and phone fields.

---

## 2. Scope & Requirements

- Search pages and examples for such fields listed as blind-index or trigram candidates or called high-entropy/safe; fix wording.
- Keep consistent with the MCP manifests and skill files.

---

## 3. Notes

Swept showcase pages, example tabs, and demo fixtures (encryptedDatatableFixture.ts, encryptedDataList.get.ts) via katlux_inspect_project. Found no showcase page or demo fixture calling national ID, document number, or phone high-entropy/safe or blind-indexing them. Aligned the four showcase copy locations to explicitly include `document numbers` alongside national IDs, SSNs, tax IDs, and phone numbers, matching `packages/katlux-mcp-helper/src/data/encryption.manifest.json` and the encryption skill files (`blind-index-search.vue`, `EncryptionSuitabilityTab.vue`, `EncryptionLocalProvidersTab.vue`, `datatable.vue`). Verification: `npm run ai:test -- tests/pages/providers.test.ts tests/pages/components/datatable.test.ts` passed (2/2 files, 18/18 tests).

---

## 4. Acceptance Criteria

- [x] No showcase page, example or demo fixture describes national ID, document number or phone as high-entropy/safe or blind-indexes them.
- [x] Pages match the MCP manifests and skill files.
