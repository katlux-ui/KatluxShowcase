# [TASK-118] EncryptionProvider Design Alignment & Unified Option Forwarding

- **Status**: `[x] CLOSED`
- **Priority**: `P1 (High)`
- **Target Milestone**: `v0.4.0-alpha`
- **Component / Package**: @katlux/providers
- **Type**: `Refactor / Architecture`
- **Related Tasks**: DEBT-053
- **Assignee**: Unassigned
- **Created At**: 2026-11-20T21:44:16.243Z
- **Updated**: 2026-11-20
- **Closed At**: 2026-11-20T22:23:21.806Z

---

## 1. Objective

Subtask 1 of DEBT-053 (Design Alignment & Option Forwarding).

Why this task exists:
Adding a single security or KDF configuration flag (such as allowUnboundAadFallback, allowInsecureKdf, or maxSaltDerivations) currently requires synchronized manual edits across 8+ places:
1. IEncryptionContext (packages/katlux-providers/services/types/encryption/context.ts)
2. IProviderEncryptionOptions (packages/katlux-providers/services/types/encryption/context.ts)
3. ICWebCryptoOptions (CWebCryptoEncryptionProvider.ts)
4. ICWebCryptoAESCBCOptions (CWebCryptoAESCBCProvider.ts)
5. ICNodeCryptoOptions (CNodeCryptoEncryptionProvider.ts) — plus inline constructor option types on AEncryptionProvider, CRSAEncryptionProvider, and CECDHEncryptionProvider
6. All 5 branches of createEncryptionProvider (encryptionFactory.ts)
7. buildEncryptionContext (DataProvider/encryptionHelpers.ts)
8. buildRequestEncryptionContext (RequestProvider/requestHelpers/requestIdentityHelpers.ts)

This manual duplication caused BUG-096/BUG-097 option-dropping bugs. This task also locks the target pipeline design (Option A vs Option B) before TASK-119 modifies the 5 providers.

---

## 2. Scope & Requirements

1. Present and confirm Option A (Template-Method Pipeline in AEncryptionProvider + Record/Batch Session Hooks) vs Option B (Composable EnvelopeCodec + ICipherEngine) vs Option C (Minimal Helpers) before coding.
2. Refactor packages/katlux-providers/services/types/encryption/context.ts to introduce:
   - IBaseEncryptionProviderOptions (shared constructor/keyring/KDF/policy/asymmetric-security options, including hmacKey)
   - IEncryptionOperationOptions (adds runtime envelope/AAD/strict/error-handling options)
   - IEncryptionContext extends IEncryptionOperationOptions (+ url, method, isServer)
   - IProviderEncryptionOptions extends IEncryptionOperationOptions (+ factory/DataProvider/RequestProvider/search options)
   Update ICWebCryptoOptions, ICWebCryptoAESCBCOptions, ICNodeCryptoOptions, and RSA/ECDH/AEncryptionProvider constructors to derive from IBaseEncryptionProviderOptions, and move _configuredKid initialization into AEncryptionProvider.
3. Add typed key tuples (PROVIDER_CONSTRUCTOR_OPTION_KEYS, ENCRYPTION_CONTEXT_KEYS) and shared pickProviderOptions / pickEncryptionContext helpers in EncryptionProvider/encryptionHelpers.ts (re-exported via EncryptionProvider/index.ts), omitting undefined keys so object spreads never clobber defaults.
4. Wire encryptionFactory.ts, DataProvider/encryptionHelpers.ts (buildEncryptionContext), and RequestProvider/requestHelpers/requestIdentityHelpers.ts (buildRequestEncryptionContext) to those helpers, and add sentinel-forwarding drift-guard tests.

---

## 3. Notes

Architectural Decision Summary:
- Option A (Recommended): Template-Method Pipeline in AEncryptionProvider + Per-Record/Batch Session Hooks. Preserves existing class hierarchy & static methods, guarantees subclasses cannot bypass security invariants (metadata validation, AAD enforcement, SyntaxError redaction, strict checks, onDecryptError routing), and supports CNodeCrypto sync path via shared pure helpers.
- Option B: Composable EnvelopeCodec + ICipherEngine drivers (cleaner engine isolation, but forces duplicating an async/sync codec split for NodeCrypto and breaks protected subclass hooks).
- Option C: Minimal helper extraction keeping 5 provider overrides (rejected: leaves 4 divergent decrypt/traversal loops prone to BUG-097-style drift).

---

## 4. Notes

Approved Design Gate (2026-11-21): User confirmed Option A (Template-Method Pipeline in AEncryptionProvider + Per-Record/Batch Session Hooks).

Rejected alternatives:
- Option B (Composable EnvelopeCodec + ICipherEngine): cleaner engine isolation, but requires duplicating an async/sync codec split for CNodeCrypto and breaks protected subclass hooks.
- Option C (Minimal helper extraction): leaves 4 divergent decrypt/traversal loops prone to BUG-097-style drift.

---

## 5. Acceptance Criteria

- [x] **Design Gate Confirmed**: Align with the user on Option A (Template-Method Pipeline in `AEncryptionProvider` + Record/Batch Session Hooks) as the target architecture for `TASK-119` before writing implementation code.
- [x] **Type Hierarchy Unified**: Define `IBaseEncryptionProviderOptions` and `IEncryptionOperationOptions` in `packages/katlux-providers/services/types/encryption/context.ts` (re-exported via `EncryptionProvider/index.ts`); derive `IEncryptionContext`, `IProviderEncryptionOptions`, `ICWebCryptoOptions`, `ICWebCryptoAESCBCOptions`, `ICNodeCryptoOptions`, and `AEncryptionProvider`/`CRSAEncryptionProvider`/`CECDHEncryptionProvider` constructor options from them with zero duplicated option declarations.
- [x] **Centralized `_configuredKid`**: Type `AEncryptionProvider` constructor with `IBaseEncryptionProviderOptions` (removing `[key: string]: any`) and initialize `protected _configuredKid = options?.kid || options?.keyId` once in `AEncryptionProvider` instead of duplicating it across all 5 subclasses.
- [x] **Single Factory Option Picker**: Replace the 5 duplicated option-copying blocks in `encryptionFactory.ts` (`createEncryptionProvider`) with one shared `pickProviderOptions` helper backed by a typed key tuple (`PROVIDER_CONSTRUCTOR_OPTION_KEYS`), preserving `kid: options.kid || options.keyId` fallback and RSA/ECDH key/curve extraction.
- [x] **Single Context Forwarder**: Make `buildEncryptionContext` (`DataProvider/encryptionHelpers.ts`) and `buildRequestEncryptionContext` (`RequestProvider/requestHelpers/requestIdentityHelpers.ts`) delegate to one shared `pickEncryptionContext` helper backed by a typed key tuple (`ENCRYPTION_CONTEXT_KEYS`), preserving their existing public signatures and omitting `undefined` values so spreads never overwrite defaults.
- [x] **Drift Guard Tests**: Add compile-time key coverage checks and a unit test passing unique sentinel values for every forwarded key through `buildEncryptionContext`, `buildRequestEncryptionContext`, and all 5 `createEncryptionProvider` branches to prove no option can be silently dropped.
- [x] **Zero Regressions**: All `EncryptionProvider`, `DataProvider`, and `RequestProvider` tests (`npm run ai:test`) and `npm run ai:check` pass after the final edit.
