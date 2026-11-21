# [BUG-117] Verify Forged targetKid Envelopes by Default in reencryptDataset / reencryptBatch

- **Status**: `[x] CLOSED`
- **Priority**: `P1 (High)`
- **Target Milestone**: `v0.4.0-alpha`
- **Component / Package**: `@katlux/providers` (`packages/katlux-providers/services/EncryptionProvider/**`)
- **Type**: `Bugfix / Security`
- **Related Tasks**: TASK-079, BUG-098
- **Assignee**: Unassigned
- **Updated**: 2026-11-19

---

## 1. Objective

Split from BUG-098 (finding m5): In `processRowFieldReencryption` (`reencryptField.ts:192-196`), when `envelope.kid === options.targetKid && !options.force`, if `!options.strict` (which is `undefined` / `false` by default), any row with a forged `kid === targetKid` is skipped without verifying authenticity under `targetKey`, and `reencryptDataset` returns `success: true`. Even under `strict: true`, lines 231-249 silently re-encrypt forged `kid === targetKid` envelopes if an older key in `keyring` decrypts them instead of flagging the forged `kid` unless recovery is explicitly requested.

---

## 2. Scope & Requirements

- Always verify `envelope.kid === options.targetKid` envelopes against `targetKey` by default in `reencryptField.ts` (unless explicitly disabled via `verifyTargetKid: false`).
- Report forged `kid === targetKid` envelopes as `ERR_REKEY_INTEGRITY_FAILED` unless `recoverForgedTargetKid: true` is explicitly set.

---

## 3. Acceptance Criteria

- [x] In `reencryptBatch` / `reencryptDataset` (`reencryptField.ts:192-259`), always verify envelopes where `envelope.kid === options.targetKid` against `targetKey` by default (even when `options.strict` is not set), unless explicitly disabled via `verifyTargetKid: false`.
- [x] Fail with `ERR_REKEY_INTEGRITY_FAILED` when `targetKey` authentication fails on a forged `kid === targetKid` envelope instead of silently skipping the row and returning `success: true`.
- [x] Do not silently re-encrypt forged `kid === targetKid` envelopes decrypted by an older keyring key unless `recoverForgedTargetKid: true` is explicitly set.
