# [BUG-028] Fast Non-Cryptographic Passphrase Hash Oracle Stored in LocalStorage Cache Key

- **Status**: `[ ] TODO`
- **Priority**: `P2 (Major / Security)`
- **Target Milestone**: `v0.3.0-alpha`
- **Component / Package**: `@katlux/providers` / `RequestProvider.ts`, `cryptoUtils.ts`
- **Related Files**: `packages/katlux-providers/services/RequestProvider/RequestProvider.ts:299-301`, `packages/katlux-providers/services/EncryptionProvider/cryptoUtils.ts:90-101`
- **Assignee**: Unassigned

---

## Description

In `RequestProvider.ts:301`, cache keys for encrypted requests append a discriminator based on the key:
```ts
const encSuffix = encOptions
    ? `|enc_${encOptions.keyId || encOptions.kid || (typeof encOptions.key === 'string' ? fastKeyHash(encOptions.key) : '1')}`
    : ''
```

`fastKeyHash` (in `cryptoUtils.ts:90-101`) is a 64-bit non-cryptographic hash (Murmur/FNV-style). 

When requests are cached using `CLocalStorageCache` or `CIndexedDBCache`, the full cache key containing `|enc_<fastKeyHash>` is permanently stored in browser `localStorage` or `IndexedDB`.

### Threat Model:
An attacker who gains read access to browser storage (e.g. via XSS, physical device access, or backup inspection) can extract this 64-bit hash. Because `fastKeyHash` executes in nanoseconds without any work factor, an attacker can test billions of passphrase candidates per second on a commodity GPU, completely bypassing the 310,000 PBKDF2 iterations protecting the actual AES ciphertext.

---

## Acceptance Criteria

1. **Remove Raw Passphrase Hash from Persistent Storage Keys**:
   - `RequestProvider` must NEVER use `fastKeyHash(rawPassphrase)` in cache keys.
   - Cache keys must rely exclusively on `encOptions.kid`, `encOptions.keyId`, or a one-way HMAC-SHA256 fingerprint derived using a domain-separated salt.
2. **Storage Audit**:
   - Inspect all keys written to `localStorage` and `IndexedDB` to ensure no passphrase-derived fast hash or oracle is present.
3. **Automated Unit Tests**:
   - Add a test in `cacheKey-namespacing.spec.ts` asserting that cache keys generated with string passphrases do not contain the output of `fastKeyHash(key)`.
