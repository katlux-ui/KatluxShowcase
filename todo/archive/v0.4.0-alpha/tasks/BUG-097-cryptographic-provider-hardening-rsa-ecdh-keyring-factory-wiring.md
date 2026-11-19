# [BUG-097] Cryptographic Provider Hardening: RSA/ECDH Keyring & Factory Wiring, CBC kdf:none Guard, Non-Strict AAD Enforcement & SyntaxError Plaintext Leak

- **Status**: `[x] CLOSED`
- **Priority**: `P0 (Critical)`
- **Target Milestone**: `v0.4.0-alpha`
- **Component / Package**: `@katlux/providers` (`packages/katlux-providers/services/EncryptionProvider/**`)
- **Type**: `Bugfix / Security`
- **Related Tasks**: TASK-079
- **Assignee**: Unassigned
- **Updated**: 2026-11-19

---

## 1. Objective

Re-evaluation of cryptographic providers after BUG-069 uncovered multiple remaining vulnerabilities across M4, M5, m1, m2, and m6:

1. **M4 — RSA/ECDH Lose `allowedKids` & Keyring via Factory, Ignore `keys` Lookup & `onDecryptError`, and AES-CBC Allows Unsalted `kdf: 'none'`**:
   - `createEncryptionProvider` (`encryptionFactory.ts:69-88`) instantiates `new CRSAEncryptionProvider(pub, priv)` and `new CECDHEncryptionProvider(pub, priv, curve)` without passing `allowedKids`, `activeKid`, `kid`, `keyId`, `keys`, or `allowedAlgorithms`.
   - `CRSAEncryptionProvider` (`lines 167, 237, 367, 464`) and `CECDHEncryptionProvider` (`lines 187, 286, 391`) only check `this.publicKey`/`this.privateKey` (and `options.publicKey`/`options.privateKey`) and ignore `this.keys` / `options.keys` keyring lookup by `payload.kid` or `activeKid`.
   - In `CRSAEncryptionProvider.decrypt` (`lines 521-522, 606`) and `CECDHEncryptionProvider.decrypt` (`lines 631-632`), metadata and field decryption errors are thrown raw instead of routing through `this._handleDecryptError(...)`.
   - `CWebCryptoAESCBCProvider._deriveCBCKeysInternal` (`CWebCryptoAESCBCProvider.ts:358-429`) has no `_assertKdfAllowed` check and silently permits `kdf: 'none'` (unsalted SHA-512 of passphrase) on both encryption and decryption even when `allowInsecureKdf` is `false`.

2. **m1 — Non-Strict AAD Is Purely Advisory (Any AAD-less Envelope Under the Same Key Is Accepted in Every Field, Including `reencryptBatch` Under `strict: true`)**:
   - In all 5 providers (`CWebCryptoEncryptionProvider.ts:566, 584`, `nodeCryptoHelpers.ts:181, 194`, `CWebCryptoAESCBCProvider.ts:637, 672`, `CRSAEncryptionProvider.ts:314, 331, 568, 585`, `CECDHEncryptionProvider.ts:505, 522`) and `AEncryptionProvider.ts:458` / `CNodeCryptoEncryptionProvider.ts:516`: when `options.strict` is not `true`, setting `payload.aad = false` on an envelope skips AAD completely (`shouldApplyAad = false`), and omitting `payload.aad` triggers a silent retry without `additionalData`.
   - In `reencryptKeyring.ts:89` (`if (envelope.aad !== false)`) and `reencryptField.ts:57` (`decryptWithOptionalAadFallback`), `envelope.aad: false` or omitted `envelope.aad` bypasses AAD verification even when `options.strict: true` is set.

3. **m2 — AAD Canonicalization Ambiguities & `?t=1` Bound Response Decrypting for `?t=2`**:
   - In `bindFieldAad` (`encryptionHelpers.ts:147-151`), line 149 hardcodes `bindRequestContextAad: false` and overwrites `aad` without incorporating `req:${method}:${normalizeUrl(url)}`. Whenever field encryption or `valueEncryption: true` (the default!) is used with `bindRequestContextAad: true`, the request URL and query string (`?t=1` vs `?t=2`) are completely dropped on both encrypt and decrypt, even under `strict: true`.
   - `baseAad` and `options.aad` are concatenated without escaping or length-framing in `bindFieldAad` (`encryptionHelpers.ts:114-126`) and `buildAadString` (`reencryptKeyring.ts:39`), allowing `baseAad = "x|record:7"` with no record ID to collide with `baseAad = "x"` and `id = 7`.
   - `aadFields` serialization in `bindFieldAad` (`encryptionHelpers.ts:138-143`) and `buildAadString` (`reencryptKeyring.ts:55-63`) collides `null` with `'null'`, `undefined` with `''`, and `7` with `'7'`, while `data = { id: null }` serializes `recordId` as `'null'`.
   - `bindFieldAad` only inspects `data.id` and `data._id`, whereas `reencryptKeyring.ts` (`extractDefaultRowId`) inspects `id`, `_id`, `uuid`, and `key`.

4. **m6 — Raw `SyntaxError` Still Leaks ~10-Character Plaintext Prefix in 4 of 5 Providers**:
   - `CNodeCryptoEncryptionProvider.ts:542, 675`, `CWebCryptoAESCBCProvider.ts:696`, `CRSAEncryptionProvider.ts:356, 606`, and `CECDHEncryptionProvider.ts:544` still rethrow raw V8 `SyntaxError` on `JSON.parse` failure, leaking a snippet of the decrypted plaintext.

5. **M5 — Un-zeroed Passphrase Bytes in Stream Cipher**:
   - `resolveWrappingKey` in `CWebCryptoStreamCipher.ts:99` encodes the passphrase into `phraseBytes` without zeroing it in a `finally` block.

---

## 2. Scope & Requirements

- 1. Update `encryptionFactory.ts`, `CRSAEncryptionProvider.ts`, and `CECDHEncryptionProvider.ts` to forward and enforce `allowedKids`, `activeKid`, `kid`, `keyId`, `keys` (keyring resolution by `kid`), `allowedAlgorithms`, and `_handleDecryptError`.
- 2. Add `_assertKdfAllowed` to `CWebCryptoAESCBCProvider.ts` to forbid `kdf: 'none'` on encryption and require `allowInsecureKdf: true` on decryption.
- 3. Harden AAD enforcement across all 5 providers and `reencryptBatch` (`reencryptKeyring.ts`, `reencryptField.ts`) so configured/bound AAD cannot be stripped via `payload.aad = false` or omitted `payload.aad` unless `allowUnboundAadFallback: true` is explicitly configured.
- 4. Fix `bindFieldAad` (`encryptionHelpers.ts`) and `buildAadString` (`reencryptKeyring.ts`) to append request context AAD (`|req:${method}:${normalizeUrl(url)}`) when `bindRequestContextAad: true`, escape/frame `baseAad` and `aad`, type-tag `aadFields` values, ignore `null` record IDs, and support `uuid`/`key` primary keys consistently.
- 5. Sanitize `SyntaxError` in `CNodeCryptoEncryptionProvider.ts`, `CWebCryptoAESCBCProvider.ts`, `CRSAEncryptionProvider.ts`, and `CECDHEncryptionProvider.ts`, and zero `phraseBytes` in `CWebCryptoStreamCipher.ts`.

---

## 3. Acceptance Criteria

- [x] Forward `allowedKids`, `activeKid`, `kid`, `keyId`, `keys`, and `allowedAlgorithms` to `CRSAEncryptionProvider` and `CECDHEncryptionProvider` in `createEncryptionProvider` (`encryptionFactory.ts:69-88`).
- [x] Resolve public and private keys from `options.keys` / `this.keys` by `payload.kid` and `activeKid` in `CRSAEncryptionProvider` and `CECDHEncryptionProvider`, and route metadata/field decryption errors in `decrypt()` through `this._handleDecryptError(...)` so `onDecryptError` and `__decryptErrors` work consistently.
- [x] Add `_assertKdfAllowed` enforcement to `CWebCryptoAESCBCProvider` so `kdf: 'none'` is rejected on encryption (`ERR_INSECURE_KDF`) and requires `allowInsecureKdf: true` on decryption.
- [x] Enforce AAD verification by default whenever AAD is configured (`aad`, `aadFields`, `baseAad`, `bindRequestContextAad: true`, or record/field AAD) across all 5 encryption providers and `reencryptBatch` (`reencryptKeyring.ts`, `reencryptField.ts`), rejecting envelopes with `payload.aad === false` or missing AAD unless legacy fallback is explicitly enabled via `allowUnboundAadFallback: true`.
- [x] Preserve request context AAD (`|req:${method}:${normalizeUrl(url)}`) in `bindFieldAad` (`encryptionHelpers.ts:147-151`) when `options.bindRequestContextAad === true` so field- and value-encrypted payloads bound to `/api/data?t=1` fail authentication when replayed for `/api/data?t=2`.
- [x] Escape/frame `baseAad` and `options.aad` in `bindFieldAad` and `buildAadString`, disambiguate `aadFields` value types (`null` vs `'null'`, `undefined` vs `''`, primitives) and `id: null`, and align `bindFieldAad` primary key extraction (`id`, `_id`, `uuid`, `key`) with `extractDefaultRowId`.
- [x] Sanitize `SyntaxError` on `JSON.parse` failure in `CNodeCryptoEncryptionProvider` (`decryptValueSync` and `decryptValue`), `CWebCryptoAESCBCProvider`, `CRSAEncryptionProvider`, and `CECDHEncryptionProvider` so decrypted plaintext prefixes are never leaked in error messages, and zero `phraseBytes` in `CWebCryptoStreamCipher.ts` (`resolveWrappingKey`).
