# [TASK-079] Comprehensive Encryption Architecture Audit: Bugs, Leaks, Architecture & Performance

- **Status**: `[x] CLOSED`
- **Priority**: `P1 (High)`
- **Target Milestone**: `v0.4.0-alpha`
- **Component / Package**: `@katlux/providers` (`packages/katlux-providers/services/EncryptionProvider/**`, `packages/katlux-providers/services/DataProvider/**`)
- **Type**: `Architecture / Audit`
- **Related Tasks**: None
- **Assignee**: Unassigned
- **Updated**: 2026-11-22
- **Closed At**: 2026-11-22T22:59:11.671Z

---

## 1. Objective

The Katlux encryption subsystem (`@katlux/providers` EncryptionProvider, `CKeyManager`, `CSearchIndex`, and encrypted `DataProvider` / `RequestProvider` / `CacheProvider` integrations) requires a comprehensive end-to-end audit and test campaign covering functional bugs, memory/key/cache leaks, architectural problems, and performance bottlenecks.

Recent investigation into test timeouts (`bug082.spec.ts` and `builtin-keyring.spec.ts`) exposed severe hidden KDF caching and concurrency bugs in `CWebCryptoEncryptionProvider` and `CNodeCryptoEncryptionProvider` (where concurrent `Promise.all` batch encryptions triggered $N$ separate 310,000-iteration PBKDF2 derivations with $N$ distinct salts, and `Uint8Array` vs. Base64 `string` salt comparisons caused `_cachedKey` and `_keyringCache` to always miss on `decrypt()`). Similar subtle defects in key lifecycle, buffer zeroization, cache eviction, AAD/context binding, and provider integration must be systematically uncovered and resolved.

---

## 2. Scope & Requirements

- 1. **Functional Bugs & Edge Cases**: Deep-dive audit of `AEncryptionProvider`, `CWebCryptoEncryptionProvider`, `CNodeCryptoEncryptionProvider`, `CWebCryptoAESCBCProvider`, `CKeyManager` (key wrapping, HKDF/PBKDF2, asymmetric/symmetric helpers), and `CSearchIndex` (blind indexes, trigrams, range buckets) across browser WebCrypto and Node.js runtimes.
- 2. **Memory, Key Material & Cache Leaks**: Verify strict zeroization of raw key buffers (`Buffer.fill(0)`, `Uint8Array.fill(0)`), bounded LRU behavior and eviction cleanup of `_decryptSaltCache`, `_keyringCache`, `_inflightKeyCache`, and `acquireSaltDerivationSlot` concurrency queues, plus complete cleanup on `clearKeys()`, `setDefaultKey()`, `setKeyring()`, `Symbol.dispose`, and `Symbol.asyncDispose`.
- 3. **Architectural Consistency & Honesty**: Audit how encryption integrates with `ADataProvider`, `AEncryptedClientProvider`, `CAPIFlatServerDataProvider`, `CFlatServerDataProvider`, `CAPITreeServerDataProvider`, `CTreeServerDataProvider`, `RequestProvider`, and `CacheProvider` (envelope schema validation, strict mode AAD enforcement, key rotation / `kid` propagation, post-decryption candidate verification, and threat-model boundaries).
- 4. **Performance & Concurrency**: Audit and benchmark KDF derivation deduplication (including `CWebCryptoAESCBCProvider` and `CNodeCryptoEncryptionProvider` async in-flight encryption paths), batch `encryptFields` / `decryptFields` throughput, blind-index trigram HMAC generation overhead, and worker/event-loop contention under realistic multi-row datasets.

---

## 3. Notes

### Already Completed Initial Remediation (Baseline)
During test suite timeout investigation (`bug082.spec.ts` and `builtin-keyring.spec.ts`), we identified and fixed three critical performance/caching bugs that had caused full-suite test execution to take 170.58s (and time out >5000ms under parallel worker load):
1. **Concurrent Initial `encrypt()` Cache-Miss Stampede (`CWebCryptoEncryptionProvider.ts`)**: Added `_inflightKeyCache` deduplication in `_resolveCryptoKeyInternal` when `!saltOverride && !options?.kdfSalt`. Previously, `Promise.all(rows.map(r => cipher.encryptField(...)))` on a fresh provider caused all $N$ concurrent calls to miss `_cachedKey`, generating $N$ distinct random salts and running 310,000-iteration PBKDF2 $N$ times on encrypt — which then forced downstream `ServerDataProvider` decryptions to run PBKDF2 $N$ more times (once per row's unique salt).
2. **`Uint8Array` vs. Base64 `string` Salt Comparison Mismatch (`CWebCryptoEncryptionProvider.ts` & `CNodeCryptoEncryptionProvider.ts`)**: `decryptValue()` / `decryptValueSync()` decoded `payload.salt` into a `Uint8Array` via `CKeyManager.fromBase64(payload.salt)` and passed it as `saltOverride`, while `_cachedSalt` and `_keyringCache` stored Base64 `string`s. Comparing `saltOverride === this._cachedSalt` was always `false`, forcing a redundant 310,000-iteration PBKDF2 derivation on the first decrypt. Fixed by normalizing `saltOverride` to Base64 before comparison.
3. **`_keyringCache` Skipped During `decrypt()` When `saltOverride` Was Present (`CWebCryptoEncryptionProvider.ts` & `CNodeCryptoEncryptionProvider.ts`)**: Relaxed the `!saltOverride` guard on `_keyringCache` lookup so cached/warmed keyring entries are reused during decryption whenever `normalizedSalt === cached.salt`.
4. **Extractable DEK for Key Wrapping (`tests/audit-remediation/e2ee-happy-paths.test.ts`)**: Updated `CKeyManager.generateAESKey(256, 'AES-GCM', true)` in HP 1 so the generated DEK is extractable when wrapped with `CKeyManager.wrapKey`.
5. **Impact**: Reduced full `npm run ai:test` duration from **170.58s** down to **88.22s** without needing custom test timeout overrides.

---

## 4. Acceptance Criteria

- [x] Fix concurrent initial `encrypt()` PBKDF2 cache-miss stampede in `CWebCryptoEncryptionProvider` via `_inflightKeyCache` deduplication so parallel `Promise.all` batch encryptions share one derived key and salt instead of generating N salts and running N derivations.
- [x] Normalize `saltOverride` (`Uint8Array` / `ArrayBuffer` -> Base64 string) before comparing against `_cachedSalt` and `_keyringCache` in `CWebCryptoEncryptionProvider` and `CNodeCryptoEncryptionProvider`, and allow `_keyringCache` lookup when `saltOverride` matches `cached.salt`.
- [x] Audit all encryption providers (`AEncryptionProvider`, `CWebCryptoEncryptionProvider`, `CNodeCryptoEncryptionProvider`, `CWebCryptoAESCBCProvider`, `CKeyManager`, `CSearchIndex`) for remaining functional bugs, edge cases, and cross-runtime incompatibilities.
- [x] Audit for memory leaks, un-zeroed key/plaintext buffers, unbounded caches (`_decryptSaltCache`, `_keyringCache`, `_inflightKeyCache`, global salt derivation slot maps), and improper `clearKeys()` / `Symbol.dispose` / `Symbol.asyncDispose` cleanup.
- [x] Audit encryption architecture across client/server DataProviders, RequestProvider, and CacheProviders (envelope format consistency, AAD binding, keyring rotation, blind-index trigrams, and range bucket security/honesty).
- [x] Profile and benchmark encryption/decryption and blind-index performance under high concurrency, large batch payloads, and multi-tenant key rotation; eliminate any redundant KDF derivations, buffer copies, or serialization bottlenecks.
- [x] Add comprehensive regression and stress test suites covering all identified bugs, leak vectors, architectural invariants, and performance budgets.
