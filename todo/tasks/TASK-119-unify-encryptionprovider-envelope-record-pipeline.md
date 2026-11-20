# [TASK-119] Unify EncryptionProvider Envelope & Record Pipeline

- **Status**: `[x] CLOSED`
- **Priority**: `P1 (High)`
- **Target Milestone**: `v0.4.0-alpha`
- **Component / Package**: @katlux/providers
- **Type**: `Refactor / Architecture`
- **Related Tasks**: TASK-118, DEBT-053
- **Assignee**: Unassigned
- **Created At**: 2026-11-20T21:44:17.616Z
- **Updated**: 2026-11-20
- **Closed At**: 2026-11-20T22:46:13.104Z

---

## 1. Objective

Subtask 2 of DEBT-053 (Unified Envelope & Record Pipeline).

Why this task exists:
While AEncryptionProvider already implements partial encrypt/decrypt/_decryptRecordFields logic (inherited by CWebCryptoEncryptionProvider and CWebCryptoAESCBCProvider), 3 of the 5 providers still bypass it and all 5 duplicate value-level envelope handling:
- CRSAEncryptionProvider overrides encrypt() and decrypt() (_decryptItem) for shared-DEK optimization, batch unwrapped-key caching, and legacy top-level wrappedKey cleanup — bypassing _resolveOutboundKeyringOptions, localMemo, chunked yielding, and buildLegacyRequestContextOptions fallback.
- CECDHEncryptionProvider overrides encrypt() (encryptFieldsWithSharedDEK) and decrypt() (_decryptItem) for shared ephemeral ECDH+HKDF DEK optimization and batch key caching — bypassing _resolveOutboundKeyringOptions, valueEncryption: false handling, localMemo, chunked yielding, and buildLegacyRequestContextOptions fallback.
- CNodeCryptoEncryptionProvider overrides decrypt() (_decryptRowAsync) and duplicates the full traversal/AAD/strict check loop again in decryptSync()/_decryptRowSync() and encryptSync().
- All 5 providers (plus nodeCryptoHelpers.ts) duplicate JSON.stringify/UTF-8 encoding, AAD byte conversion, resolveDecryptionAadOrThrow + unbound AAD fallback retry, buffer zeroing, JSON.parse + SyntaxError redaction, and redundant validateEnvelopeMetadata/maxAllowedIterations/allowedKids checks.

Without unifying this pipeline, every cross-cutting security fix (as seen in BUG-097) must be patched across 4-5 separate implementations and easily drifts.

---

## 2. Scope & Requirements

Implement Option A from TASK-118 across AEncryptionProvider, encryptionHelpers.ts, nodeCryptoHelpers.ts, and all 5 concrete providers:
1. Extract shared envelope/JSON/error helpers (aadToBytes, combineCiphertextAndTag, parseDecryptedJsonSafely, normalizeDecryptError) and pure sync-compatible record/AAD-fallback helpers into encryptionHelpers.ts.
2. Make AEncryptionProvider own the canonical encrypt, decrypt, _decryptRecordFields, encryptValue, and decryptValue pipelines, exposing:
   - Primitive hooks: _assertSupportedEnvelopeAlgorithm, _sealPayload, _unsealPayload (with optional _usesAsymmetricEnvelopeSignature flag for centralized ECDSA sign/verify).
   - Session/record hooks: _beginEncryptRecordSession (per-record DEK sharing for RSA/ECDH), _beginDecryptBatchSession (Promise<CryptoKey> memoization for RSA/ECDH; Buffer cache + finally dispose/zeroing for NodeCrypto), _prepareFieldDecryptContext, and _finalizeDecryptedRecord (for RSA legacy top-level wrappedKey fallback & cleanup).
3. Remove override encrypt/decrypt/_decryptItem/_decryptRowAsync and redundant metadata/KDF-limit/SyntaxError/AAD-fallback code from all 5 providers.
4. Keep CNodeCryptoEncryptionProvider's *Sync API strictly synchronous by delegating to the shared pure helpers in encryptionHelpers.ts / nodeCryptoHelpers.ts.

---

## 3. Notes

Prerequisite: Wait for TASK-118 completion (especially design alignment AC[0], IBaseEncryptionProviderOptions, and centralized _configuredKid). Follow-on tasks TASK-120 (symmetric KDF guard/salt cache) and TASK-121 (asymmetric keyring lookup) extract the remaining key-derivation/keyring duplication once this pipeline is unified.

---

## 4. Acceptance Criteria

- [x] **Shared Envelope Codec Helpers**: Extract `aadToBytes`, `combineCiphertextAndTag`, `parseDecryptedJsonSafely` (always zeroing decrypted byte buffers in `finally` and throwing sanitized `SyntaxError` with zero plaintext leakage), and `normalizeDecryptError` into `EncryptionProvider/encryptionHelpers.ts`; remove duplicated JSON parsing, `SyntaxError` sanitization, and buffer-zeroing blocks from all 5 providers and `nodeCryptoHelpers.ts`.
- [x] **Unified `encryptValue` / `decryptValue` in `AEncryptionProvider`**: Move envelope serialization, `_validateEnvelopeMetadata`, provider-level algorithm mismatch checks (always enforced even when `strict: false`), asymmetric signature sign/verify, `resolveDecryptionAadOrThrow`, unbound AAD fallback retry (reusing the already-derived key without re-running KDF/unwrap), `parseDecryptedJsonSafely`, and `normalizeDecryptError` into `AEncryptionProvider`. Remove duplicated `encryptValue`/`decryptValue` pipelines and redundant `allowedKids`/`maxAllowedIterations` checks from all 5 providers so subclasses only implement key derivation and `_sealPayload`/`_unsealPayload` hooks.
- [x] **Unified `encrypt` / `decrypt` & Traversal**: Remove `override encrypt` and `override decrypt` (`_decryptItem` / `_decryptRowAsync`) from `CRSAEncryptionProvider`, `CECDHEncryptionProvider`, and `CNodeCryptoEncryptionProvider` so all 5 providers share `AEncryptionProvider`'s canonical `encrypt`, `decrypt`, `_decryptRecordFields`, `encryptField`, and `decryptField` (including `_resolveOutboundKeyringOptions`, `localMemo`, chunked array yielding, `strictViolationKeys`, `buildLegacyRequestContextOptions`, and `onDecryptError`/`__decryptErrors` routing).
- [x] **Per-Record Encrypt & Batch Decrypt Sessions (RSA / ECDH / NodeCrypto)**: Implement `_beginEncryptRecordSession` (strictly scoped per single record object, never shared across array items, preserving `valueEncryption: false` when no fields match) so RSA (`sharedKey: true`) and ECDH still create 1 ephemeral DEK per record. Implement `_beginDecryptBatchSession` (always cleaned up via `session?.dispose?.()` in `try/finally`): RSA/ECDH memoize `Promise<CryptoKey>` (preventing duplicate concurrent unwraps under `Promise.all`), and NodeCrypto zeroes non-retained temporary `Buffer`s. Preserve RSA legacy top-level `payload.wrappedKey` fallback and post-decrypt `result.wrappedKey` cleanup (respecting `preserveDomainWrappedKey`) via `_prepareFieldDecryptContext` / `_finalizeDecryptedRecord` hooks.
- [x] **CNodeCrypto Sync Parity**: Keep `CNodeCryptoEncryptionProvider`'s synchronous API (`encryptSync`, `decryptSync`, `encryptValueSync`, `decryptValueSync`, `warmupKeySync`, `encryptFieldsSync`, `decryptFieldsSync`) strictly synchronous with `Buffer.fill(0)` hygiene in `finally`, backed by shared pure validation/AAD/JSON/traversal helpers in `encryptionHelpers.ts` so sync and async behavior cannot diverge.
- [x] **Edge-Case & Regression Tests**: Verify tests explicitly cover (a) RSA/ECDH per-record shared DEK isolation across array rows & single-unwrap concurrency under `Promise.all`, (b) `buildLegacyRequestContextOptions` and `allowUnboundAadFallback` across all 5 providers, (c) `SyntaxError` plaintext redaction across all 5 providers + NodeCrypto sync, (d) cross-algorithm rejection in non-strict mode, (e) `strictViolationKeys` & `onDecryptError`/`__decryptErrors` routing, and (f) asymmetric ECDSA signature verification & TOFU key pinning.
- [x] **Full Suite & Gate Checks**: All `EncryptionProvider`, `DataProvider`, and `RequestProvider` tests (`npm run ai:test`) and `npm run ai:check` pass after the final edit.
