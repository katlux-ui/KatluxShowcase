# [TASK-025-4] Multi-User Unauthorized Writer & Account Key Isolation Tests

- **Status**: `[x] COMPLETED`
- **Priority**: `P1 (High)`
- **Parent Epic**: `[TASK-025]` (file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/TASK-025-provider-security-integration-tests.md)
- **Target Milestone**: `Next Release`
- **Component / Package**: `@katlux/providers` / `CKeyManager`, `EncryptionProviders`
- **Assignee**: Antigravity
- **Depends on**: `[BUG-001]`, `[BUG-002]`

---

## Description
Prove that multi-user envelope encryption correctly isolates unauthorized users, prevents forged records from non-members, enforces revocation on key rotation, and blocks cross-account/cross-record ciphertext transposition.

## Source References
- [CKeyManager.ts](file:///home/cagatay/Desktop/projects/KatluxShowcase/packages/katlux-providers/services/EncryptionProvider/CKeyManager.ts) (`generateAccountDataKey`, `wrapAccountKeyForUser`, `unwrapAccountKeyForUser`)
- Baseline & Extended Spec: [envelope-multiuser.spec.ts](file:///home/cagatay/Desktop/projects/KatluxShowcase/packages/katlux-providers/services/EncryptionProvider/envelope-multiuser.spec.ts)

## Target Test File
- [envelope-multiuser.spec.ts](file:///home/cagatay/Desktop/projects/KatluxShowcase/packages/katlux-providers/services/EncryptionProvider/envelope-multiuser.spec.ts)

## Test Cases
- [x] **Non-member cannot read.** User C with own keypair but no wrapped account key attempts `unwrapAccountKeyForUser` on A's wrapped blob. It rejects, and decrypting records with User C's rogue key rejects.
- [x] **Non-member cannot write in a way members accept.** User C generates their own account key with the same `kid` string and encrypts a record. When member B decrypts, decryption fails with authentication tag mismatch.
- [x] **Revoked member after rotation.** User B is removed and account key is rotated (new DEK re-wrapped for A only):
  - B can still decrypt older records encrypted under old key (by design for historical records).
  - B cannot decrypt newly encrypted records.
  - Records written by B with the old key are detectable via `kid` mismatch.
- [x] **Cross-account isolation.** Account X's DEK cannot decrypt Account Y's records even when record IDs collide (enforced via AAD account binding + separate keys).
- [x] **Record transposition across users.** Moving an encrypted `ssn` field from record 1 (Alice) to record 2 (Bob) fails to decrypt due to AAD record binding (`|record:id|field:name`). Field-to-field transposition within the same record is also proven rejected.
- [x] **`extractable: false` enforcement.** Verify that an unwrapped account key cannot be exported (`subtle.exportKey('raw')`, `subtle.exportKey('jwk')`, and `CKeyManager.exportAESKey` reject).

## Acceptance Criteria
- [x] All 7 multi-user security test cases pass green.
- [x] Mutation check 1: Temporarily set default `extractable: true` in `CKeyManager.ts:507` and confirmed 2 tests fail immediately.
- [x] Mutation check 2: Temporarily bypassed `recordPart` in `AEncryptionProvider.ts:128` and confirmed record transposition test fails immediately.
- [x] No conditional assertions or `expect(true).toBe(true)`.

## Resolution & Mutation Check
- **Tests Added**: 6 comprehensive security isolation tests added to `envelope-multiuser.spec.ts` under suite `C4: Multi-User Security & Isolation Guards (TASK-025-4)`.
- **Mutation Tested**:
  1. Default `extractable: boolean = true` in `CKeyManager.unwrapAccountKeyForUser`: both baseline and security suite tests caught extractability violation and failed.
  2. Empty `recordPart = ''` in `AEncryptionProvider._bindFieldAad`: record transposition attack test failed with `promise resolved instead of rejecting`, proving that record-level AAD binding is actively preventing ciphertext transplantation.
