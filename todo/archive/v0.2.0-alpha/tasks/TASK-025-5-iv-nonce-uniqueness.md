# [TASK-025-05] IV & Nonce Uniqueness Security Integration Tests

- **Status**: `[ ] TODO`
- **Priority**: `P1 (High)`
- **Target Milestone**: `Next Release`
- **Component / Package**: `@katlux/providers` / `EncryptionProviders`
- **Parent Task**: `TASK-025`
- **Related Tasks**: None
- **Assignee**: Antigravity

---

## 1. Objective

Prove cryptographic nonce misuse resistance across all encryption providers: verify that Initialization Vectors (IVs) are globally unique, exact lengths (12 bytes for GCM, 16 bytes for CBC), freshly generated via cryptographically secure RNG per operation, and never reused across fields, records, or batch calls.

---

## 2. Scope & Requirements

_Implementation scope pending definition._

---

## 3. Source References

- [CNodeCryptoEncryptionProvider.ts](../../../../packages/katlux-providers/services/EncryptionProvider/CNodeCryptoEncryptionProvider.ts) (`crypto.randomBytes`)
- [CWebCryptoEncryptionProvider.ts](../../../../packages/katlux-providers/services/EncryptionProvider/CWebCryptoEncryptionProvider.ts) (`crypto.getRandomValues`)
- [CSearchIndex.ts](../../../../packages/katlux-providers/services/EncryptionProvider/CSearchIndex.ts) (deterministic indexing)

---

## 4. Target Test File

- [EncryptionProvider.nonce-uniqueness.spec.ts](../../../../packages/katlux-providers/services/EncryptionProvider/EncryptionProvider.nonce-uniqueness.spec.ts)

---

## 5. Test Cases

- [x] **GCM IV uniqueness (WebCrypto + Node).** Encrypted the same plaintext 10,000 times with the same key. All IVs are verified strictly unique (`new Set(ivs).size === 10000`), exactly 12 bytes, and resulting ciphertexts all distinct.
- [x] **AES-CBC IV uniqueness.** Validated for CBC: 1,000 operations produced 1,000 distinct IVs, exactly 16 bytes, and 1,000 distinct ciphertexts.
- [x] **Field-level distinct IVs.** One record with 20 encrypted fields receives 20 distinct IVs across `CWebCryptoEncryptionProvider`, `CNodeCryptoEncryptionProvider` (sync and async), and `CWebCryptoAESCBCProvider` (no IV reuse across sibling fields).
- [x] **Bulk / batch encrypt IVs.** Batch array encryption routines generate independent IVs and distinct ciphertexts per element.
- [x] **RNG invocation check.** Spied on `crypto.getRandomValues` and `crypto.randomBytes` to assert it is called once per encryption operation (prevents static/cached IV bugs).
- [x] **Deterministic search tokens are not IVs.** Documented and tested that `CSearchIndex` blind index tokens are deterministic by design, and strictly segregated from the IV generation path.

---

## 6. Resolution & Mutation Check

- **Tests Added**: 7 comprehensive nonce uniqueness integration tests in `EncryptionProvider.nonce-uniqueness.spec.ts`.
- **Mutation Tested**: Injected `const iv = Buffer.alloc(12, 1)` into line 485 of `CNodeCryptoEncryptionProvider.ts`. The 10,000 uniqueness test, sibling fields test, and RNG invocation check all failed immediately, proving test sensitivity.

---

## 7. Acceptance Criteria

- [x] All IV uniqueness tests pass without memory leaks or degradation (7/7 passed in ~2.1s).
- [x] Mutation check: Temporarily mocked a static IV in `CNodeCryptoEncryptionProvider.ts:485` (`Buffer.alloc(12, 1)`) and confirmed 3 tests immediately fail.
- [x] No conditional assertions or `expect(true).toBe(true)`.
