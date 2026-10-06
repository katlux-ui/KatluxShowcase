# [TASK-025-5] IV & Nonce Uniqueness Security Integration Tests

- **Status**: `[x] COMPLETED`
- **Priority**: `P1 (High)`
- **Parent Epic**: `[TASK-025]` (file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/TASK-025-provider-security-integration-tests.md)
- **Target Milestone**: `Next Release`
- **Component / Package**: `@katlux/providers` / `EncryptionProviders`
- **Assignee**: Antigravity
- **Depends on**: None

---

## Description
Prove cryptographic nonce misuse resistance across all encryption providers: verify that Initialization Vectors (IVs) are globally unique, exact lengths (12 bytes for GCM, 16 bytes for CBC), freshly generated via cryptographically secure RNG per operation, and never reused across fields, records, or batch calls.

## Source References
- [CNodeCryptoEncryptionProvider.ts](file:///home/cagatay/Desktop/projects/KatluxShowcase/packages/katlux-providers/services/EncryptionProvider/CNodeCryptoEncryptionProvider.ts) (`crypto.randomBytes`)
- [CWebCryptoEncryptionProvider.ts](file:///home/cagatay/Desktop/projects/KatluxShowcase/packages/katlux-providers/services/EncryptionProvider/CWebCryptoEncryptionProvider.ts) (`crypto.getRandomValues`)
- [CSearchIndex.ts](file:///home/cagatay/Desktop/projects/KatluxShowcase/packages/katlux-providers/services/EncryptionProvider/CSearchIndex.ts) (deterministic indexing)

## Target Test File
- [EncryptionProvider.nonce-uniqueness.spec.ts](file:///home/cagatay/Desktop/projects/KatluxShowcase/packages/katlux-providers/services/EncryptionProvider/EncryptionProvider.nonce-uniqueness.spec.ts)

## Test Cases
- [x] **GCM IV uniqueness (WebCrypto + Node).** Encrypted the same plaintext 10,000 times with the same key. All IVs are verified strictly unique (`new Set(ivs).size === 10000`), exactly 12 bytes, and resulting ciphertexts all distinct.
- [x] **AES-CBC IV uniqueness.** Validated for CBC: 1,000 operations produced 1,000 distinct IVs, exactly 16 bytes, and 1,000 distinct ciphertexts.
- [x] **Field-level distinct IVs.** One record with 20 encrypted fields receives 20 distinct IVs across `CWebCryptoEncryptionProvider`, `CNodeCryptoEncryptionProvider` (sync and async), and `CWebCryptoAESCBCProvider` (no IV reuse across sibling fields).
- [x] **Bulk / batch encrypt IVs.** Batch array encryption routines generate independent IVs and distinct ciphertexts per element.
- [x] **RNG invocation check.** Spied on `crypto.getRandomValues` and `crypto.randomBytes` to assert it is called once per encryption operation (prevents static/cached IV bugs).
- [x] **Deterministic search tokens are not IVs.** Documented and tested that `CSearchIndex` blind index tokens are deterministic by design, and strictly segregated from the IV generation path.

## Acceptance Criteria
- [x] All IV uniqueness tests pass without memory leaks or degradation (7/7 passed in ~2.1s).
- [x] Mutation check: Temporarily mocked a static IV in `CNodeCryptoEncryptionProvider.ts:485` (`Buffer.alloc(12, 1)`) and confirmed 3 tests immediately fail.
- [x] No conditional assertions or `expect(true).toBe(true)`.

## Resolution & Mutation Check
- **Tests Added**: 7 comprehensive nonce uniqueness integration tests in `EncryptionProvider.nonce-uniqueness.spec.ts`.
- **Mutation Tested**: Injected `const iv = Buffer.alloc(12, 1)` into line 485 of `CNodeCryptoEncryptionProvider.ts`. The 10,000 uniqueness test, sibling fields test, and RNG invocation check all failed immediately, proving test sensitivity.
