# [TASK-025-2] Node GCM Tag Truncation Security Integration Tests

- **Status**: `[x] COMPLETED`
- **Priority**: `P1 (High)`
- **Parent Epic**: `[TASK-025]` (file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/TASK-025-provider-security-integration-tests.md)
- **Target Milestone**: `Next Release`
- **Component / Package**: `@katlux/providers` / `CNodeCryptoEncryptionProvider`
- **Assignee**: Antigravity
- **Depends on**: `[BUG-011]`

---

## Description
Prove that the Node.js crypto provider strictly enforces a 16-byte (128-bit) GCM authentication tag across all decryption paths (async `decrypt()`, combined format, field-level encryption, envelope/account-key mode, and legacy fallback). A truncated tag (e.g. 12, 8, 4 bytes) must never be accepted.

## Source References
- [CNodeCryptoEncryptionProvider.ts:524-546](file:///home/cagatay/Desktop/projects/KatluxShowcase/packages/katlux-providers/services/EncryptionProvider/CNodeCryptoEncryptionProvider.ts#L524-L546) (`decryptCiphertextWithKey`)
- [CNodeCryptoEncryptionProvider.ts:759](file:///home/cagatay/Desktop/projects/KatluxShowcase/packages/katlux-providers/services/EncryptionProvider/CNodeCryptoEncryptionProvider.ts#L759) (envelope / account-key path)
- Existing baseline: [CNodeCryptoEncryptionProvider.spec.ts:659](file:///home/cagatay/Desktop/projects/KatluxShowcase/packages/katlux-providers/services/EncryptionProvider/CNodeCryptoEncryptionProvider.spec.ts#L659) (`decryptSync` separate tag check)

## Target Test File
- [CNodeCryptoEncryptionProvider.tag-truncation.spec.ts](file:///home/cagatay/Desktop/projects/KatluxShowcase/packages/katlux-providers/services/EncryptionProvider/CNodeCryptoEncryptionProvider.tag-truncation.spec.ts)

## Test Cases
- [x] **Async `decrypt()` with truncated separate `tag`.** Provide a separate `tag` field of 12, 8, or 4 bytes. It must reject with "exactly 16 bytes" error.
- [x] **Combined format tag truncation.** For payloads without separate `payload.tag` where the tag is appended to `ciphertext`, strip the last 4 bytes and re-encode. Decryption must fail with an auth error (`isAuthOrDecryptionError` true), never treating shortened tail as valid tag.
- [x] **Combined format too short.** Ciphertext shorter than 16 bytes in combined format must reject with "Ciphertext too short…".
- [x] **Field-level and account-key paths.** Test field-level (`fields: [...]`) and envelope / account-key decrypt paths with truncated tags. Each must reject.
- [x] **Legacy-AAD fallback must not hide truncation.** A truncated-tag payload must not be accepted by the legacy fallback branch. Assert fallback is not entered or final result rejects.
- [x] **Cross-runtime tag validation.** WebCrypto-produced envelope with truncated tag fed to Node provider must reject; Node-produced envelope with truncated tag fed to WebCrypto must reject.
- [x] **Explicit `authTagLength: 16`.** Spy on `crypto.createDecipheriv` and assert that every Node GCM decipher is initialized with `{ authTagLength: 16 }`.

## Acceptance Criteria
- [x] All 7 test cases implemented and passing green.
- [x] Mutation check: Temporarily commented out tag length validation in `CNodeCryptoEncryptionProvider.ts` (lines 534-536) and confirmed tests fail (2 tests failed).
- [x] No conditional assertions or `expect(true).toBe(true)`.

## Resolution & Mutation Check
- **Tests Added**: 7 comprehensive security integration tests in `CNodeCryptoEncryptionProvider.tag-truncation.spec.ts`.
- **Mutation Tested**: Lines 534-536 of `CNodeCryptoEncryptionProvider.ts` (`if (authTag.length !== 16)`). Commenting out this block caused the separate tag check and legacy-AAD fallback tests to fail immediately with tag length errors, proving test sensitivity.
