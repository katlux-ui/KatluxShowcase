# [BUG-098] Hash Raw-Key Map Keys and Add Bounded LRU Eviction to Key Caches

- **Status**: `[x] CLOSED`
- **Priority**: `P1 (High)`
- **Target Milestone**: `v0.4.0-alpha`
- **Component / Package**: `@katlux/providers` (`packages/katlux-providers/services/EncryptionProvider/**`, `packages/katlux-providers/services/RequestProvider/**`)
- **Type**: `Bugfix / Security`
- **Related Tasks**: TASK-079
- **Assignee**: Unassigned
- **Updated**: 2026-11-19

---

## 1. Objective

Finding m3: Raw key material is used directly as keys of module-level unbounded `Map`s, and provider `_keyringCache` maps lack bounded eviction:

1. In `packages/katlux-providers/services/EncryptionProvider/keyManager/keySignatures.ts:13, 235`, `export const _bidxHmacKeyCache = new Map<string, CryptoKey>()` is an unbounded module-level `Map` that uses `const cacheKey = \`\${resolvedKey}:\${targetIterations}\`` — storing the raw plaintext HMAC passphrase directly as a heap Map key.
2. In `packages/katlux-providers/services/RequestProvider/requestHelpers/requestIdentityHelpers.ts:41, 70-85`, `const ephemeralKeyDiscriminators = new Map<string, string>()` is an unbounded module-level `Map` that uses `keyLookup = rawKey` (raw passphrase) or `Array.from(rawKey).join(',')` (raw binary key bytes) directly as a heap Map key.
3. Module-level caches and provider `_keyringCache` maps lack bounded LRU eviction.

---

## 2. Scope & Requirements

- Hash key material before indexing into `_bidxHmacKeyCache` (`keySignatures.ts`) and `ephemeralKeyDiscriminators` (`requestIdentityHelpers.ts`) using `getSafeKeyIdentifier` / SHA-256 digest.
- Add bounded LRU eviction (e.g. max 100 entries) to `_bidxHmacKeyCache`, `ephemeralKeyDiscriminators`, and provider `_keyringCache` maps.

---

## 3. Notes

Split findings m4, m5, m7, and m8/m9 into BUG-116, BUG-117, BUG-118, and BUG-119 for single-concern tracking.

---

## 4. Acceptance Criteria

- [x] Replace raw key material in module-level Map keys in `_bidxHmacKeyCache` (`keySignatures.ts:13, 235`) and `ephemeralKeyDiscriminators` (`requestIdentityHelpers.ts:41, 70-85`) with hashed identifiers (`getSafeKeyIdentifier` / SHA-256 digest).
- [x] Enforce bounded LRU eviction (e.g. max 100 entries) on `_bidxHmacKeyCache`, `ephemeralKeyDiscriminators`, and provider `_keyringCache` maps.
