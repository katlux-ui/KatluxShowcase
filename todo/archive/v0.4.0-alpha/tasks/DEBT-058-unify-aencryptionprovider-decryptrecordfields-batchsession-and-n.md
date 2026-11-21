# [DEBT-058] Unify AEncryptionProvider._decryptRecordFields batchSession and non-session retry paths

- **Status**: `[x] CLOSED`
- **Priority**: `P3 (Low)`
- **Target Milestone**: `v0.4.0-alpha`
- **Component / Package**: `@katlux/providers` (`packages/katlux-providers/services/EncryptionProvider/**`)
- **Type**: `Refactor / Architecture`
- **Related Tasks**: DEBT-053
- **Assignee**: Unassigned
- **Created At**: 2026-11-20T23:35:56.068Z
- **Updated**: 2026-11-20
- **Closed At**: 2026-11-20T23:53:21.196Z

---

## 1. Objective

In `packages/katlux-providers/services/EncryptionProvider/AEncryptionProvider.ts` (L629-L693), `_decryptRecordFields` splits into two branches: when `!batchSession` (WebCrypto GCM/CBC), AAD fallback retries invoke `this.decryptValue(env, fallbackOpts)` and re-run `_resolveDecryptKeyMaterial`; when `batchSession` is present (RSA/ECDH/NodeCrypto), it duplicates the 10-step `_decryptValueWithSession` preamble inline so `keyMaterial` is reused across fallback attempts.

---

## 2. Scope & Requirements

- Refactor _decryptValueWithSession / _decryptRecordFields in AEncryptionProvider.ts to handle optional field-level AAD fallback lists in one unified path regardless of whether a batchSession exists.
- Remove the duplicated inline preamble in _decryptRecordFields.

---

## 3. Notes

Follow-up architectural polish identified during DEBT-053 review. Non-blocking minor cleanup.

---

## 4. Acceptance Criteria

- [x] Unify the !batchSession and batchSession decryption paths inside AEncryptionProvider._decryptRecordFields (or _decryptValueWithSession) into one shared code path that resolves keyMaterial once and reuses it across buildFieldAadFallbackOptions retries.
- [x] Ensure WebCrypto-GCM and WebCrypto-CBC do not re-run _resolveDecryptKeyMaterial when retrying field-level AAD fallbacks, while preserving RSA/ECDH/NodeCrypto batchSession and _releaseDecryptKeyMaterial semantics.
- [x] Verify all EncryptionProvider unit tests (including TASK-119-unified-envelope-record-pipeline.spec.ts), full npm run ai:test, and npm run ai:check pass cleanly.
