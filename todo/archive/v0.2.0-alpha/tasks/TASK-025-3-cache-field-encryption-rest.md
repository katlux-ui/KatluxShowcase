# [TASK-025-3] Cache × Field Encryption at Rest Integration Tests

- **Status**: `[x] COMPLETED`
- **Priority**: `P1 (High)`
- **Parent Epic**: `[TASK-025]` (file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/TASK-025-provider-security-integration-tests.md)
- **Target Milestone**: `Next Release`
- **Component / Package**: `@katlux/providers` / `RequestProvider`, `CacheProviders`
- **Assignee**: Antigravity
- **Depends on**: `[BUG-013]`

---

## Description
Prove that response caching adheres to strict confidentiality guarantees when combined with field-level encryption (`fields: [...]`), ensuring that sensitive and unlisted fields never appear as plaintext in raw cache storage across all client and server cache adapters.

## Source References
- [RequestProvider.ts:667-685](file:///home/cagatay/Desktop/projects/KatluxShowcase/packages/katlux-providers/services/RequestProvider/RequestProvider.ts#L667-L685) (cache-at-rest full envelope, `fields: undefined, valueEncryption: false`)
- [RequestProvider.ts:548-560](file:///home/cagatay/Desktop/projects/KatluxShowcase/packages/katlux-providers/services/RequestProvider/RequestProvider.ts#L548-L560) (read-side unwrap)

## Target Test File
- [RequestProvider.cache-encryption.spec.ts](file:///home/cagatay/Desktop/projects/KatluxShowcase/packages/katlux-providers/services/RequestProvider/RequestProvider.cache-encryption.spec.ts)

## Test Cases (parametrized over Memory, LocalStorage, BrowserSession, Cookie, Application, ServerSession)
- [x] **Full envelope at rest.** Response `{ id, name, ssn, meta: { createdBy } }` with `fields: ['ssn']`. Inspect raw storage (`localStorage.getItem`, `document.cookie`, internal cache map):
  - Storage is a single full envelope (`__encrypted: true`).
  - None of `name`, `ssn`, `createdBy` appear in plaintext (verifying the "Major 1" guarantee across `CMemoryCache`, `CLocalStorageCache`, `CBrowserSessionCache`, `CCookieCache`, `CApplicationCache`, and `CServerSessionCache`).
- [x] **Double layer unwrapping.** When the server already returns field-encrypted data (`ssn` is an envelope inside a plain object), cache stores a full envelope wrapping the object. On read, caller receives fully decrypted data (both layers unwrapped).
- [x] **As-is storage for full envelopes.** When server returns a full envelope (`__encrypted: true`), the cache stores it as-is without double-wrapping (`isFullEnvelope` branch).
- [x] **`decryptOnSSR: false` on server cache.** Cache contains ciphertext, and returned value during SSR is ciphertext.
- [x] **Cache key leakage protection.** Assert that sensitive headers (`authorization`, `cookie`, `x-csrf-token`) are not leaked into the generated cache key (`uniqueKey`).
- [x] **Cache hit after key rotation.** Data cached under key A, provider rotates to key B (`kid` change). Assert deterministic cache key isolation invalidates old cache entries and triggers refetch cleanly.

## Acceptance Criteria
- [x] All test cases implemented and passing across all cache adapters (11/11 tests green).
- [x] Mutation check: Temporarily commented out cache-at-rest encryption (line 683 of `RequestProvider.ts`) and confirmed 7 tests failed immediately.
- [x] No conditional assertions or `expect(true).toBe(true)`.

## Resolution & Mutation Check
- **Tests Added**: 11 integration tests in `RequestProvider.cache-encryption.spec.ts` covering all 6 client and server cache adapters, double-layer unwrap, `isFullEnvelope` passthrough, `decryptOnSSR: false` ciphertext retention, header sanitization in `uniqueKey`, and `kid` rotation cache isolation.
- **Mutation Tested**: Disabled line 683 of `RequestProvider.ts` (`dataToCache = await cipherProvider.encrypt(dataToCache, cacheContext)`). All 6 adapter tests and the double-wrap test failed immediately with plaintext detected in raw cache storage, proving test sensitivity.
