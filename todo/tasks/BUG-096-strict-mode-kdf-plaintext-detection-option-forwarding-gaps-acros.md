# [BUG-096] Strict Mode KDF, Plaintext Detection & Option Forwarding Gaps Across Providers, Factory, RequestProvider & DataProvider

- **Status**: `[x] CLOSED`
- **Priority**: `P0 (Critical)`
- **Target Milestone**: `v0.4.0-alpha`
- **Component / Package**: `@katlux/providers` (`packages/katlux-providers/services/EncryptionProvider/**`, `packages/katlux-providers/services/RequestProvider/**`, `packages/katlux-providers/services/DataProvider/**`)
- **Type**: `Bugfix / Security`
- **Related Tasks**: TASK-079
- **Assignee**: Unassigned
- **Updated**: 2026-11-19

---

## 1. Objective

Re-evaluation of the cryptographic core engine after BUG-068 revealed several remaining vulnerabilities and incomplete fixes across M1, M2, M3, and M6:

1. **M1 — Strict Mode Rejects Async `CryptoKey`/Raw Key Providers, 64-Byte CBC Raw Keys & `{ encKey, macKey }` Pairs (`ERR_INSECURE_KDF`), and Context Builders Drop Flags**:
   - `_validateEnvelopeMetadata` (`AEncryptionProvider.ts:235-245`) runs synchronously before `resolveRawKey` awaits async `TKeyProvider` functions (`() => Promise<CryptoKey | Uint8Array>`). `isRawKeyOrCryptoKey` (`encryptionHelpers.ts:191-200`) invokes `key()`, sees a Promise (`'then' in evaluated`), and returns `false`, causing `strict: true` to reject all async `CryptoKey`/raw key providers with `ERR_INSECURE_KDF`.
   - `isRawKeyOrCryptoKey` (`encryptionHelpers.ts:180-190`) only accepts `byteLength === 32` and `'privateKey' in key || 'publicKey' in key`. In `CWebCryptoAESCBCProvider`, valid 64-byte raw keys (`Uint8Array(64)`) and `{ encKey, macKey }` keypair objects fail `isRawKeyOrCryptoKey` and throw `ERR_INSECURE_KDF` under `strict: true`.
   - `buildEncryptionContext` in `packages/katlux-providers/services/DataProvider/encryptionHelpers.ts:64-93` still drops `allowInsecureKdf`, `unencryptedFields`, `maxAllowedIterations`, and `maxSaltDerivations`. `createEncryptionProvider` (`encryptionFactory.ts:36-105`) drops `maxSaltDerivations` and `allowedAlgorithms`.

2. **M2 — `warmupKey` Cache Identifier Mismatch for Function Key Providers & Cold-Cache No-Op in `CWebCryptoAESCBCProvider`**:
   - While `options._warmedKey` mutation was removed from `CWebCryptoEncryptionProvider`, `_warmedKey?: any` remains on `IEncryptionContext` (`context.ts:50`).
   - `CWebCryptoEncryptionProvider.warmupKey` (`CWebCryptoEncryptionProvider.ts:428, 439`) assigns `this._cachedKeyId = getKeyIdentifier(options?.key, this.defaultKey)` (hashing the uninvoked function object reference `__key_N__`), whereas `_resolveCryptoKeyInternal` (`line 198`) compares `this._cachedKeyId === getSafeKeyIdentifier(rawKey)` (hashing the resolved string/bytes). Thus `warmupKey` always misses `_cachedKey` for function key providers.
   - `CWebCryptoAESCBCProvider.warmupKey` (`CWebCryptoAESCBCProvider.ts:139-149`) never sets `this._cachedKeyId`, causing `this._cachedKeyId === currentKeyId` (`line 219`) to evaluate `undefined === currentKeyId` (`false`), making `warmupKey()` a no-op on cold cache.

3. **M3 — Strict Mode Still Fails to Detect Plaintext Injection Outside `fields` Mode in `RequestProvider` (`{ balance: 999999 }` Accepted as Authentic) & Primitives/Empty Objects**:
   - In `decryptResponsePayloadIfNeeded` (`requestExecutionHelpers.ts:137-146`, formerly `RequestProvider.ts:883`), `cipherProvider.decrypt` is only called if `isPayloadEncrypted(cipherProvider, result) || (encOptions.fields && encOptions.fields.length > 0)`. When `strict: true` is used outside `fields` mode, a pure plaintext response `{ balance: 999999 }` has `isEnvelope === false` and `isPayloadEncrypted === false`, so `cipherProvider.decrypt` is completely bypassed and `{ balance: 999999 }` is accepted as authentic.
   - `isPayloadEncrypted` (`requestIdentityHelpers.ts:367-375`) and `isDataEncrypted` (`DataProvider/encryptionHelpers.ts:41-45`) only check `data[0]` for arrays.
   - `AEncryptionProvider.decrypt` (`AEncryptionProvider.ts:485-552`) and `CNodeCryptoEncryptionProvider.decrypt`/`decryptSync` return unencrypted primitive payloads (`"plaintext"`, `999999`, `true`) and empty objects `{}` as-is without throwing a strict decryption violation under `strict: true`.

4. **M6 — Distinct-Salt PBKDF2 Budget Bypass via Direct `decryptValue`/`decryptField`, Unforwarded `maxSaltDerivations`, and `reencryptBatch`**:
   - `attachSaltDerivationBudget` is only called in `decrypt()` and `decryptSync()`, leaving `decryptValue()`, `decryptValueSync()`, `decryptField()`, and `reencryptBatch` (`createBatchKeyLookup` in `reencryptKeyring.ts:212-259`) without a distinct-salt derivation cap.

---

## 2. Scope & Requirements

- 1. Update `encryptionHelpers.ts`, `AEncryptionProvider.ts`, `CWebCryptoEncryptionProvider.ts`, `CNodeCryptoEncryptionProvider.ts`, and `CWebCryptoAESCBCProvider.ts` so `isRawKeyOrCryptoKey` recognizes 64-byte raw keys and `{ encKey, macKey }` objects, and KDF strict validation runs against the resolved key material after `resolveRawKey` (supporting async `TKeyProvider` functions).
- 2. Update `encryptionFactory.ts`, `DataProvider/encryptionHelpers.ts` (`buildEncryptionContext`), and `RequestProvider/requestHelpers/requestIdentityHelpers.ts` (`buildRequestEncryptionContext`) to forward all encryption context flags (`allowInsecureKdf`, `unencryptedFields`, `maxAllowedIterations`, `maxSaltDerivations`, `allowedAlgorithms`).
- 3. Clean up `_warmedKey` from `services/types/encryption/context.ts`, fix `CWebCryptoEncryptionProvider.warmupKey` to compute `_cachedKeyId` from the resolved raw key, and set `_cachedKeyId` in `CWebCryptoAESCBCProvider.warmupKey`.
- 4. Update `decryptResponsePayloadIfNeeded` (`requestExecutionHelpers.ts`), `isPayloadEncrypted`, `isDataEncrypted`, `AEncryptionProvider.decrypt`, `CNodeCryptoEncryptionProvider.decrypt`/`decryptSync`, `CRSAEncryptionProvider.decrypt`, and `CECDHEncryptionProvider.decrypt` so `strict: true` rejects unencrypted responses (`{ balance: 999999 }`), primitives, and empty objects outside `fields` mode.
- 5. Attach and enforce `attachSaltDerivationBudget` in `decryptValue`, `decryptValueSync`, `decryptField`, and `reencryptBatch` (`createBatchKeyLookup`).

---

## 3. Acceptance Criteria

- [x] Validate KDF requirements against the resolved key material after awaiting `resolveRawKey` so async `TKeyProvider` functions (`() => Promise<CryptoKey | Uint8Array>`), AES-CBC 64-byte raw keys (`Uint8Array(64)`), and `{ encKey, macKey }` keypair objects succeed under `strict: true` without throwing `ERR_INSECURE_KDF`.
- [x] Distinguish high-entropy raw/CryptoKey envelopes from legacy unsalted SHA-256 passphrase envelopes (`kdf: 'none'`) so `strict: true` never requires `allowInsecureKdf: true` for raw/CryptoKey encryption, and `strict: true` rejects unsalted `kdf: 'none'` passphrase envelopes unless explicitly permitted.
- [x] Forward `allowInsecureKdf`, `unencryptedFields`, `maxAllowedIterations`, `maxSaltDerivations`, and `allowedAlgorithms` across `createEncryptionProvider` (`encryptionFactory.ts`), `buildEncryptionContext` (`DataProvider/encryptionHelpers.ts`), and `buildRequestEncryptionContext` (`requestIdentityHelpers.ts`).
- [x] Remove dead `_warmedKey` from `IEncryptionContext`, fix `CWebCryptoEncryptionProvider.warmupKey` to store `getSafeKeyIdentifier(rawKey)` as `_cachedKeyId` (fixing function `TKeyProvider` cache misses), and set `this._cachedKeyId = currentKeyId` in `CWebCryptoAESCBCProvider.warmupKey`.
- [x] In `RequestProvider` (`decryptResponsePayloadIfNeeded` in `requestExecutionHelpers.ts`), invoke `cipherProvider.decrypt` (or reject unencrypted payloads) whenever `encOptions.strict === true` even outside `fields` mode so pure plaintext responses like `{ balance: 999999 }` or `[{ balance: 999999 }]` are rejected instead of accepted as authentic.
- [x] Update `isPayloadEncrypted` (`requestIdentityHelpers.ts`) and `isDataEncrypted` (`DataProvider/encryptionHelpers.ts`) to scan array elements beyond `data[0]`, and update `AEncryptionProvider.decrypt` and `CNodeCryptoEncryptionProvider.decrypt`/`decryptSync` to reject unencrypted primitives and empty objects `{}` under `strict: true`.
- [x] Enforce `attachSaltDerivationBudget` across `decryptValue`, `decryptValueSync`, `decryptField`, and `reencryptBatch` (`createBatchKeyLookup`) so per-call and per-batch distinct `(salt, iterations)` PBKDF2 derivations are bounded everywhere.
