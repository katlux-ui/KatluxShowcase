# [TASK-193-20] Eliminate no-explicit-any in @katlux/providers EncryptionProvider keyManager, searchIndex, and reencrypt

- **Status**: `[x] CLOSED`
- **Priority**: `P3 (Low)`
- **Target Milestone**: `v0.5.0-alpha`
- **Component / Package**: @katlux/providers
- **Type**: `Refactor`
- **Parent Task**: `TASK-193`
- **Related Tasks**: TASK-193-12, TASK-193-19
- **Assignee**: Unassigned
- **Created At**: 2026-12-10T00:47:23.323Z
- **Updated**: 2026-12-10
- **Closed At**: 2026-12-10T13:04:07.919Z

---

## 1. Objective

Resolve the 262 @typescript-eslint/no-explicit-any warnings across 17 files in @katlux/providers EncryptionProvider submodules and search/re-encryption helpers (keyManager, searchIndex, CSearchIndex, reencrypt, reencryptDataset, rangeBucketing, and rewriteEncryptedFilters).

---

## 2. Scope & Requirements

packages/katlux-providers/services/EncryptionProvider/{keyManager,searchIndex,reencrypt}/**, CSearchIndex, reencryptDataset, rangeBucketing, rewriteEncryptedFilters (17 files), and eslint.config.mjs override promotion

---

## 3. Acceptance Criteria

- [x] Replace unintended explicit any usages in EncryptionProvider/keyManager/** (7 files, 42 warnings)
- [x] Replace unintended explicit any usages in EncryptionProvider/searchIndex/**, CSearchIndex, rewriteEncryptedFilters, and rangeBucketing (5 files, 179 warnings)
- [x] Replace unintended explicit any usages in EncryptionProvider/reencrypt/** and reencryptDataset modules (5 files, 41 warnings)
- [x] Promote packages/katlux-providers/services/EncryptionProvider/** to error in eslint.config.mjs once both EncryptionProvider tasks are complete
- [x] Verify npm run ai:check and npm run ai:test pass cleanly
