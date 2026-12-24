# [TASK-184-01] Review and remediate unintended production code change in encryptionBatchHelpers

- **Status**: `[x] CLOSED`
- **Priority**: `P1 (High)`
- **Target Milestone**: `post-opensource`
- **Component / Package**: `@katlux/providers` (`packages/katlux-providers/**`)
- **Type**: `Bugfix / Audit`
- **Parent Task**: `TASK-184`
- **Assignee**: Unassigned
- **Created At**: 2026-11-29T01:40:00.000Z
- **Updated**: 2026-11-29
- **Closed At**: 2026-11-29T01:53:30.000Z

---

## 1. Objective

Commit `b75c946` ("Increase Unit Test Branch Coverage to Meet 80% Global Threshold: 77% on branches") modified production code in `packages/katlux-providers/services/DataProvider/dataProviderHelpers/encryptionBatchHelpers.ts` (+9 lines in `prepareIncomingEncryptedRows`), re-introducing eager `populateDecryptedCache(rows)` and `decryptedNodeMap` population during pre-encrypted ingestion — an optimization explicitly removed in `TASK-128` (`commit 186ec465`).

Audit all callers and interactions (including post-`9b95fe19` cache-overflow handling), revert or properly document/guard the behavioral change, and add dual-case unit tests covering both pre-encrypted ingestion and plaintext ingestion paths.

---

## 2. Scope & Requirements

- `packages/katlux-providers/services/DataProvider/dataProviderHelpers/encryptionBatchHelpers.ts`
- Callers of `prepareIncomingEncryptedRows` across `packages/katlux-providers/services/DataProvider/**`
- `packages/katlux-providers/tests/DataProvider/dataProviderHelpers/encryptionBatchHelpers.branches.spec.ts` (and/or dedicated regression spec)
- Related showcase docs / MCP manifests / skills if any documented behavior is affected

---

## 3. Acceptance Criteria

- [x] Audit commit `b75c946` diff in `encryptionBatchHelpers.ts` against `TASK-128` (`commit 186ec465`) and all callers of `prepareIncomingEncryptedRows`
- [x] Revert the unintended eager `populateDecryptedCache` regression on pre-encrypted ingestion (or document/test if strictly required by a verified invariant)
- [x] Add dual-case unit tests verifying both negative (pre-encrypted ingestion does not eagerly call `populateDecryptedCache`) and positive (plaintext ingestion populates cache & `decryptedNodeMap`, and on-demand decryption/search/sort still work for pre-encrypted datasets)
- [x] Verify documentation, MCP manifests, and skills are in sync, and pass full `npm run ai:test` and `npm run ai:check` (all 461 test files / 3,273 tests pass, all TypeScript typechecks pass, 0 ESLint errors on modified files; 5 pre-existing unrelated `no-restricted-imports` lint errors remain in `@katlux/mcp-core` and `@katlux/mcp-helper`)
