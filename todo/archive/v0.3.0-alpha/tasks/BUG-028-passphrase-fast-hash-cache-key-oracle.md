# [BUG-028] Fast Non-Cryptographic Passphrase Hash Oracle Stored in LocalStorage Cache Key

- **Status**: `[x] CLOSED`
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

---

## Resolution

1. **Elimination of Passphrase Oracle from Cache Keys (Option A)**:
   - When explicit key identifiers (`keyId`, `kid`, or `activeKid`) are configured, `RequestProvider` uses them directly as the cache discriminator. Key IDs contain zero secret material and are completely safe for persistent storage across reloads.
   - When encryption is configured with a raw passphrase or key without an explicit key ID, `RequestProvider` generates an ephemeral, cryptographically random in-memory session discriminator (`ephem_<randomHex>`).
   - The ephemeral discriminator is retained only in an in-memory `Map` during the runtime session, ensuring identical passphrases hit the same in-memory cache and request deduplication within the session.
   - Because the value written into `localStorage` / `IndexedDB` is a purely random token with **zero bits of passphrase entropy**, it is mathematically impossible for an attacker with read access to storage to execute offline dictionary or GPU brute-force attacks. The offline verification oracle is completely eliminated.
   - A helpful one-time console warning informs developers to specify a `kid` or `keyId` if they wish to enable persistent cross-session caching in localStorage/IndexedDB.
2. **Zero Hand-Written Crypto & Zero API Pollution**:
   - No custom SHA-256 or HMAC implementations were introduced; `cryptoUtils.ts` remains clean and unchanged.
   - No hardcoded salts or pseudo-keys are embedded in the library.
3. **Storage Audit Verification**:
   - Audited all persistent storage entry points (`CLocalStorageCache`, `CIndexedDBCache`, `CKeyPinningStore`, `QueueStorageFactory`). Confirmed no passphrase-derived fast hash or oracle is stored anywhere in persistent storage.
4. **Automated Unit Tests**:
   - Added test suite `Encrypted cache key security (BUG-028 - Option A)` in `packages/katlux-providers/services/RequestProvider/cacheKey-namespacing.spec.ts` asserting that cache keys generated with string passphrases never contain `fastKeyHash(key)` or raw passphrases, use ephemeral random tokens, remain consistent within a session, reset across sessions via `RequestProvider.resetEphemeralKeyDiscriminators()`, and prioritize explicit key IDs when present.
   - Verified that all 132 RequestProvider tests and 487 EncryptionProvider tests pass.


