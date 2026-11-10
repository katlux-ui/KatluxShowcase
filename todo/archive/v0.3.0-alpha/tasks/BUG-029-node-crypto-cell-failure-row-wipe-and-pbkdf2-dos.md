# [BUG-029] Node Decryption Wipes Entire Row on Cell Failure & Missing Salt Cache Causes PBKDF2 DoS

- **Status**: `[x] CLOSED`
- **Priority**: `P2 (Major / Performance & Reliability)`
- **Target Milestone**: `v0.3.0-alpha`
- **Component / Package**: `@katlux/providers` / `CNodeCryptoEncryptionProvider.ts`
- **Related Files**: `packages/katlux-providers/services/EncryptionProvider/CNodeCryptoEncryptionProvider.ts`
- **Assignee**: Closed

---

## Description

The Node.js encryption provider (`CNodeCryptoEncryptionProvider`) exhibits two distinct issues:

1. **Row Erasure on Single Cell Error**:
   - In `decryptFields()`, if an individual cell contains an invalid or unresolvable `kid`, the Node.js implementation replaces the **entire row object** with the scalar string `'[⚠ Decryption Error]'` (`CNodeCryptoEncryptionProvider.ts:462-468`).
   - This diverges from `CWebCryptoEncryptionProvider`, which isolates errors to the specific failed field while preserving all valid and unencrypted fields in the row object.

2. **Server DoS via Missing Salt Cache**:
   - While `CWebCryptoEncryptionProvider` and `CWebCryptoAESCBCProvider` maintain an LRU `_decryptSaltCache`, `CNodeCryptoEncryptionProvider` has no salt cache.
   - When decrypting batches of envelopes carrying unique salts (with default `iter: 310000` or `iter: 600000`), every single envelope forces a synchronous/blocking or async PBKDF2 calculation on the Node event loop.
   - In SSR environments (`decryptOnSSR: true` or Nitro server handlers), this causes severe CPU exhaustion and server DoS.

---

## Acceptance Criteria

1. **Cell-Level Error Isolation**:
   - Replicate `WebCrypto` behavior: if an individual cell fails decryption, set only that specific field to an error indicator (or omit/mask it) without wiping the surrounding row object.
2. **LRU Salt Cache in Node Provider**:
   - Implement an in-memory LRU key cache (`_decryptSaltCache`) in `CNodeCryptoEncryptionProvider` keyed by `compoundKey = "${keyId}:${kdf}:${iter}:${hash}:${salt}"` with a capped capacity (e.g. 100 entries) and eviction policy.
3. **Automated Unit Tests**:
   - Add tests in `CNodeCryptoEncryptionProvider.spec.ts` asserting that (1) partial field failures preserve uncorrupted fields on the row, and (2) decrypting multiple records sharing identical salt reuses the cached derived key.

---

## Resolution

- **LRU Salt Cache (`_decryptSaltCache`)**:
  - Implemented in-memory LRU cache (`_decryptSaltCache`) and in-flight promise deduplication map (`_inFlightSaltDerivations`) in [CNodeCryptoEncryptionProvider.ts](file:///home/cagatay/Desktop/projects/KatluxShowcase/packages/katlux-providers/services/EncryptionProvider/CNodeCryptoEncryptionProvider.ts).
  - Derived keys are keyed by `compoundKey = "${keyId}:${kdf}:${iter}:${hash}:${salt}"` with maximum capacity 100 entries and O(1) Map-based LRU eviction.
  - Zero-fill eviction is safely integrated through `isKeyRetained` checking `_decryptSaltCache` entries, and clearing upon key rotation/keyring update.
- **Cell-Level Error Isolation**:
  - Refactored `decryptSync` and `decrypt` to use `_decryptRowSync` and `_decryptRowAsync`.
  - When individual fields trigger metadata errors (`_validateEnvelopeMetadata`), derivation errors, or decryption auth tag mismatches, errors are routed to `_handleDecryptError` and assigned per-field via `safeSetProperty(result, key, fallbackVal)`.
  - Surrounding uncorrupted fields and unencrypted fields on the row object remain fully intact.
- **Automated Tests**:
  - Added unit test suite in [CNodeCryptoEncryptionProvider.spec.ts](file:///home/cagatay/Desktop/projects/KatluxShowcase/packages/katlux-providers/services/EncryptionProvider/CNodeCryptoEncryptionProvider.spec.ts) validating partial cell error isolation, corrupted ciphertext isolation across array rows, identical-salt PBKDF2 key cache reuse, and 100-entry LRU eviction. All 44 tests passing.
