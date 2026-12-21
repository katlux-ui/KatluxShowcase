# [BUG-126] Fix showcase docs classifying national IDs, SSNs, and phone numbers as high-entropy safe for blind indexing

- **Status**: `[x] CLOSED`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `v0.6.0-alpha`
- **Component / Package**: `@katlux/showcase` (`apps/showcase/pages/providers/encryption/blind-index-search.vue`, `apps/showcase/pages/components/datatable.vue`)
- **Type**: `Documentation`
- **Assignee**: Unassigned
- **Created At**: 2026-12-13T14:26:58.642Z
- **Updated**: 2026-12-13
- **Closed At**: 2026-12-13T17:05:32.227Z

---

## 1. Objective

Although .agents/skills/katlux-providers/providers/encryption-searchable.md and encryption-threat-model.md were updated to warn against blind-indexing structured/bounded identifiers (national IDs, SSNs, tax IDs, phone numbers), public showcase documentation pages still describe them as high-entropy and safe for deterministic blind indexing: apps/showcase/pages/providers/encryption/blind-index-search.vue:146 lists ssn, tax_id, phone_number, and national_id as suitable high-entropy blind-index fields, and apps/showcase/pages/components/datatable.vue:121 lists SSN/tax ID as recommended high-entropy identifiers for blind indexing.

---

## 2. Scope & Requirements

- apps/showcase/pages/providers/encryption/blind-index-search.vue — move ssn, tax_id, national_id, and phone_number from Blind Index Equality Token suitability to Standard AES-256-GCM Envelope Encryption with an offline-enumeration warning; remove internal RFC/TASK/DEBT IDs from public copy on line 162
- apps/showcase/pages/components/datatable.vue — update line 121 Safe Usage disclosure to recommend only genuinely high-entropy identifiers (e.g. email address, random UUID, cryptographic token) and warn against structured/bounded IDs and phone numbers
- Audit remaining apps/showcase/pages/**, packages/katlux-mcp-helper/scripts/manifests/**, and .agents/skills/** for any stale references calling national IDs, SSNs, or phone numbers high-entropy/safe for blind indexing; rebuild MCP manifests if updated
- tests/pages/** — add or extend regression test coverage ensuring these showcase pages do not recommend SSN/national ID/phone numbers for blind indexing

---

## 3. Notes

This task is a subtask of TASK-250.

Skill files (.agents/skills/katlux-providers/providers/encryption-searchable.md and encryption-threat-model.md) were already updated, but public showcase pages were missed. Also clean up internal task/RFC references on blind-index-search.vue:162 while editing that section.

---

## 4. Acceptance Criteria

- [x] apps/showcase/pages/providers/encryption/blind-index-search.vue no longer lists ssn, tax_id, national_id, or phone_number as high-entropy or suitable for deterministic blind indexing; instead recommends unindexed AES-256-GCM envelope encryption and explains offline enumeration risk
- [x] apps/showcase/pages/components/datatable.vue removes SSN/tax ID from the blind-index high-entropy safe-usage list and aligns its disclosure with encryption-searchable.md and encryption-threat-model.md
- [x] All remaining showcase pages, MCP manifests, and .agents/skills/** files are audited so zero docs classify national IDs, SSNs, or phone numbers as high-entropy or safe for deterministic blind indexing
- [x] Regression tests verify showcase docs do not recommend SSN, national ID, or phone numbers for blind indexing; npm run ai:test and npm run ai:check pass
