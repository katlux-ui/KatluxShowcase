# [DEBT-064] Break reencrypt modules circular import via barrel index

- **Status**: `[x] CLOSED`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `post-opensource`
- **Component / Package**: `@katlux/providers` (`packages/katlux-providers/services/EncryptionProvider/**`)
- **Type**: `Refactor`
- **Related Tasks**: None
- **Assignee**: Unassigned
- **Created At**: 2026-12-21T23:02:23.947Z
- **Updated**: 2026-12-30
- **Closed At**: 2026-12-30T22:59:19.215Z

---

## 1. Objective

Two circular imports are reported: `EncryptionProvider/index.ts` -> `reencryptDataset.ts` -> `reencrypt/reencryptBatch.ts` -> `reencrypt/reencryptField.ts` -> `index.ts`, and `index.ts` -> `reencryptDataset.ts` -> `reencryptField.ts` -> `index.ts`. They risk initialisation-order bugs.

---

## 2. Scope & Requirements

- Make `reencryptField.ts` import from concrete modules instead of the package barrel `index.ts`.
- Make no behavior or public API changes.

---

## 3. Notes

Replaced `import { isEncrypted } from '../index'` with `import { AEncryptionProvider } from '../AEncryptionProvider'` and updated the two call sites in `packages/katlux-providers/services/EncryptionProvider/reencrypt/reencryptField.ts` (L438, L443) to `AEncryptionProvider.isEncrypted(...)`, matching the 1-line wrapper in `EncryptionProvider/index.ts`. No behavior, public API, docs, manifest, skill, or test changes required. Verified: `katlux_inspect_project({ scope: "slice", target: "circular", limit: 1 })` shows both EncryptionProvider cycles eliminated (only 2 unrelated `katlux-mcp-core` cycles remain); `npm run ai:test` passed (541 files / 4022 tests); `npm run ai:check` passed across all 13 monorepo targets (0 errors).

---

## 4. Acceptance Criteria

- [x] `katlux_inspect_project` reports no circular import warnings among index, reencryptDataset, reencryptBatch and reencryptField.
- [x] All existing tests pass unmodified.
- [x] `npm run ai:check` passes.
