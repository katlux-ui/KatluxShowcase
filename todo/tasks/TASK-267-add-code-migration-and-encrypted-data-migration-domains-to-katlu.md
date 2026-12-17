# [TASK-267] Add code migration and encrypted data migration domains to @katlux/mcp-helper

- **Status**: `[x] CLOSED`
- **Priority**: `P1 (High)`
- **Target Milestone**: `v0.6.0-alpha`
- **Component / Package**: `@katlux/mcp-helper` (`packages/katlux-mcp-helper/**`)
- **Type**: `Feature`
- **Related Tasks**: TASK-252-05
- **Assignee**: Unassigned
- **Created At**: 2026-12-16T20:40:03.372Z
- **Updated**: 2026-12-17
- **Closed At**: 2026-12-17T14:52:39.330Z

---

## 1. Objective

Helper MCP currently lacks dedicated migration guidance for AI agents: packages/katlux-mcp-helper/src/tools/validateCode.ts only contains placeholder deprecations (KOldTable, legacySort) with no versioned code-migration manifest, and querying crypto:migration in katlux_query fails to match batchMigration and dumps the 600-token generic crypto overview instead of actionable encrypted data migration steps.

---

## 2. Scope & Requirements

- Create a structured code and encrypted-data migrations manifest in packages/katlux-mcp-helper/scripts/manifests/ and expose migration:code and migration:encryption (plus crypto:migration alias) in packages/katlux-mcp-helper/src/tools/query.ts and getEncryption.ts
- Wire packages/katlux-mcp-helper/src/tools/validateCode.ts to the code-migrations manifest for accurate version upgrade diagnostics

---

## 3. Acceptance Criteria

- [x] katlux_query supports migration:code (and version/symbol filters) backed by a structured migrations manifest documenting breaking API, prop, slot, type, and token upgrade paths synced with CHANGELOG.md.
- [x] katlux_validate_code consumes the shared code-migrations manifest to flag deprecated or renamed Katlux props, components, types, and CSS tokens with exact upgrade replacements instead of placeholder dummy entries.
- [x] katlux_query supports migration:encryption and crypto:migration, directly returning step-by-step encrypted data migration recipes (envelope version/KDF/AAD metadata inspection, CKeyManager key rotation, cursor-resumable reencryptDataset / reencryptBatch with dryRun, CSearchIndex blind-index re-tokenization, and encrypted IndexedDB/cache migration).
- [x] Unit tests verify code migration queries, validator deprecation diagnostics, and encrypted data migration recipe resolution.
