# [DEBT-053] Eliminate EncryptionProvider Duplication & Overengineering (Unified Envelope Pipeline & Option Forwarding)

- **Status**: `[x] CLOSED`
- **Priority**: `P1 (High)`
- **Target Milestone**: `v0.4.0-alpha`
- **Component / Package**: `@katlux/providers` (`packages/katlux-providers/services/EncryptionProvider/**`)
- **Type**: `Refactor / Architecture`
- **Related Tasks**: BUG-097
- **Assignee**: Unassigned
- **Updated**: 2026-11-20
- **Closed At**: 2026-11-20T23:27:04.251Z

---

## 1. Objective

During BUG-097 (which required 33 file changes and ~302k tokens), architectural review exposed significant overengineering and code duplication across the `EncryptionProvider` subsystem:

1. **5 Parallel Providers Duplicate the Entire Envelope Pipeline**:
   - `CWebCryptoEncryptionProvider`, `CNodeCryptoEncryptionProvider`, `CWebCryptoAESCBCProvider`, `CRSAEncryptionProvider`, and `CECDHEncryptionProvider` (600–780 lines each) each maintain their own `encryptValue`, `decryptValue`, record-field traversal loop, AAD expectation & fallback checks, `JSON.parse` / `SyntaxError` sanitization, and metadata validation.
   - Any cross-cutting envelope rule change (such as AAD policy, `SyntaxError` redaction, `allowedKids`, or `onDecryptError` routing) forces edits across all 5 provider classes.
2. **8-File Option-Forwarding Checklist**:
   - Adding a single configuration flag (e.g. `allowUnboundAadFallback`, `allowInsecureKdf`, `maxSaltDerivations`) currently requires manual updates in 8 places: `IEncryptionContext`, `IProviderEncryptionOptions`, `ICWebCryptoOptions`, `ICWebCryptoAESCBCOptions`, `ICNodeCryptoOptions`, all 5 branches of `createEncryptionProvider` in `encryptionFactory.ts`, `buildEncryptionContext` in `DataProvider/encryptionHelpers.ts`, and `buildRequestEncryptionContext` in `RequestProvider/requestIdentityHelpers.ts`.
3. **Asymmetric Keyring & Record Traversal Duplication (`RSA` vs `ECDH`)**:
   - `CRSAEncryptionProvider` and `CECDHEncryptionProvider` duplicate `_resolvePublicKeyAndKid`, `_resolvePrivateKeyForDecrypt`, `_decryptItem` array/object field traversal, `strictViolationKeys` checks, and `_handleDecryptError` wiring.
4. **Symmetric KDF Guard & Salt Cache Duplication (`WebCrypto GCM` vs `AES-CBC` vs `NodeCrypto`)**:
   - `_assertKdfAllowed`, `_decryptSaltCache` LRU eviction (100-entry cap), and `acquireSaltDerivationSlot` wrapping are re-implemented separately in each symmetric provider.

---

## 2. Scope & Requirements

- 1. **Pre-Implementation Design Discussion**: Present 2–3 concrete refactoring options (e.g. Template Method pattern in `AEncryptionProvider` vs composable `EnvelopeCodec` + primitive `ICipherEngine` drivers) and agree on the design with the user before coding.
- 2. **Shared Option & Context Forwarding**: Base provider option interfaces on a shared `IBaseEncryptionProviderOptions` interface and centralize context extraction so new options are defined and forwarded in one place.
- 3. **Unified Envelope & Record Pipeline**: Move record/array field traversal, `_validateEnvelopeMetadata`, `resolveDecryptionAadOrThrow`, `_handleDecryptError`, and `JSON.parse` `SyntaxError` sanitization into `AEncryptionProvider` / `encryptionHelpers.ts`.
- 4. **Shared Asymmetric & Symmetric Key Helpers**: Extract shared asymmetric keyring resolution for RSA/ECDH and shared KDF validation / salt LRU caching for symmetric providers.

---

## 3. Notes

⚠️ PRE-IMPLEMENTATION DISCUSSION REQUIRED: Align with the user on the exact class hierarchy / primitive hook boundaries before editing provider classes.

---

## 4. Notes

Approved Design Gate (2026-11-21): Option A (Template-Method Pipeline in AEncryptionProvider + Per-Record/Batch Session Hooks) confirmed by user. Exploded into TASK-118, TASK-119, TASK-120, and TASK-121.

---

## 5. Notes

Completed via subtasks TASK-118, TASK-119, TASK-120, and TASK-121. Verified all acceptance criteria against the codebase and ran full verification gates: `npm run ai:test` (396 test files, 2894 tests passed) and `npm run ai:check` (passed across all 8 monorepo targets with 0 errors).

---

## 6. Acceptance Criteria

- [x] Discuss and align on the target `AEncryptionProvider` template-method / shared pipeline architecture with the user before writing implementation code.
- [x] Unify the envelope encryption/decryption lifecycle (metadata validation, AAD resolution & fallback policy, record/array field traversal, `onDecryptError` / `__decryptErrors` routing, and `JSON.parse` `SyntaxError` sanitization) inside `AEncryptionProvider` or shared pipeline helpers so the 5 providers only implement raw primitive key derivation and cipher seal/unseal hooks.
- [x] Eliminate the 8-file option-forwarding checklist (`IEncryptionContext`, `IProviderEncryptionOptions`, `ICWebCryptoOptions`, `ICWebCryptoAESCBCOptions`, `ICNodeCryptoOptions`, `encryptionFactory.ts`, `DataProvider/encryptionHelpers.ts`, `RequestProvider/requestIdentityHelpers.ts`) by unifying shared base options and extracting a single `pickEncryptionOptions` / context-forwarding helper.
- [x] Consolidate duplicated asymmetric keyring lookup (`_resolvePublicKeyAndKid`, `_resolvePrivateKeyForDecrypt`, keypair/function resolution) shared between `CRSAEncryptionProvider` and `CECDHEncryptionProvider`.
- [x] Consolidate duplicated PBKDF2/HKDF/`none` KDF guard (`_assertKdfAllowed`), LRU `_decryptSaltCache` management, and salt derivation budget acquisition across `CWebCryptoEncryptionProvider`, `CWebCryptoAESCBCProvider`, and `CNodeCryptoEncryptionProvider`.
- [x] Verify zero regressions across all encryption, data, and request provider test suites and `npm run ai:check`.
