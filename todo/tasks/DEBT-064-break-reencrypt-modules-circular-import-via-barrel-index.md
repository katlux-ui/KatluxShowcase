# [DEBT-064] Break reencrypt modules circular import via barrel index

- **Status**: `[ ] TODO`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `post-opensource`
- **Component / Package**: `@katlux/providers` (`packages/katlux-providers/services/EncryptionProvider/**`)
- **Type**: `Refactor`
- **Related Tasks**: None
- **Assignee**: Unassigned
- **Created At**: 2026-12-21T23:02:23.947Z
- **Updated**: 2026-12-25

---

## 1. Objective

Two circular imports are reported: `EncryptionProvider/index.ts` -> `reencryptDataset.ts` -> `reencrypt/reencryptBatch.ts` -> `reencrypt/reencryptField.ts` -> `index.ts`, and `index.ts` -> `reencryptDataset.ts` -> `reencryptField.ts` -> `index.ts`. They risk initialisation-order bugs.

---

## 2. Scope & Requirements

- Make `reencryptField.ts` import from concrete modules instead of the package barrel `index.ts`.
- Make no behavior or public API changes.

---

## 3. Notes

Deferred in post-opensource (normalized milestone from 'post opensource').

---

## 4. Acceptance Criteria

- [ ] `katlux_inspect_project` reports no circular import warnings among index, reencryptDataset, reencryptBatch and reencryptField.
- [ ] All existing tests pass unmodified.
- [ ] `npm run ai:check` passes.
