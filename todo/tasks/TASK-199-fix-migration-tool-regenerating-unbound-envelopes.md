# [TASK-199] Fix migration tool regenerating unbound envelopes

- **Status**: `[x] CLOSED`
- **Priority**: `P1 (High)`
- **Target Milestone**: `v0.5.0-alpha`
- **Related Tasks**: TASK-134, TASK-135, TASK-141
- **Assignee**: Unassigned
- **Created At**: 2026-11-26T02:01:26.934Z
- **Updated**: 2026-12-11
- **Closed At**: 2026-12-11T01:24:09.465Z

---

## 1. Objective

Evaluation finding (partially/open): In the migration tool, unbound envelopes are being regenerated/re-encrypted without proper binding.

Ensure the migration tool preserves or enforces envelope binding (e.g., AAD / context / key binding) when migrating/re-encrypting records rather than producing unbound envelopes.

---

## 2. Scope & Requirements

packages/providers (encryption migration tool)

---

## 3. Notes

Elevated from `post-opensource` to `v0.5.0-opensource` (Wave 1 — Unified Crypto Core) so `v0.5.0` migration tools never emit unbound envelopes and stop drifting from `AEncryptionProvider`.

---

## 4. Notes

- Separated inbound decryption AAD (`decryptAad`) from mandatory outbound target AAD (`targetAad`) in `reencryptKeyring.ts` (`resolveFieldAadBinding`) and `reencryptField.ts` so migrated envelopes (including legacy `aad: false` / omitted-AAD envelopes decrypted via `allowUnboundAadFallback: true`, unbound envelopes already on `targetKid`, and recovered forged-`targetKid` envelopes) are always re-encrypted with AAD binding (`aad: true`) instead of regenerating unbound envelopes.\n- Rejected empty `buildAad` return values with `ERR_AAD_VIOLATION` / `ERR_STRICT_AAD_VIOLATION` so custom AAD callbacks cannot silently emit unbound envelopes.\n- Extracted shared primitives (`resolveKeyringEntry`, `resolveValidatedRawKey`, `assertKdfStrategyAllowed`, `importRawAesGcmKey`, `deriveLegacySha256AesGcmKey`) in `cryptoUtils.ts`, wired `AEncryptionProvider` and `CWebCryptoEncryptionProvider` to them, and delegated keyring lookup, key-type validation, KDF allow-list/floor/ceiling enforcement, detached GCM tag validation (`combineCiphertextAndTag`), and AAD policy validation (`resolveDecryptionAadOrThrow`) in `reencryptKeyring.ts` to those shared primitives.\n- Updated legacy test assertions that expected unbound output and added `reencryptBindingAndDelegation.spec.ts`.\n- Synced `apps/showcase/pages/providers/encryption/migration.vue`, `.agents/skills/katlux-providers/providers/encryption-key-management.md`, and `IReencryptBatchOptions` JSDoc.

---

## 5. Acceptance Criteria

- [x] Migration tool preserves or enforces envelope binding (AAD/context/key) instead of regenerating unbound envelopes
- [x] Unit tests verify migrated envelopes remain properly bound
- [x] Delegate keyring lookup, key-type validation, and KDF floor enforcement in reencryptKeyring.ts to shared EncryptionProvider primitives instead of maintaining a duplicate cryptographic pipeline.
