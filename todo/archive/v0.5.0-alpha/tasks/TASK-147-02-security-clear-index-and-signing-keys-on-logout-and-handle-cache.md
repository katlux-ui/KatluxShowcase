# [TASK-147-02] SECURITY: Clear index and signing keys on logout and handle cache decrypt failures

- **Status**: `[x] CLOSED`
- **Priority**: `P1 (High)`
- **Target Milestone**: `v0.5.0-alpha`
- **Component / Package**: @katlux/providers
- **Type**: `Security`
- **Parent Task**: `TASK-147`
- **Assignee**: Unassigned
- **Created At**: 2026-11-26T13:59:12.513Z
- **Updated**: 2026-11-26
- **Closed At**: 2026-11-26T21:38:15.054Z

---

## 1. Objective

Key lifecycle hygiene and encrypted cache error-handling defects identified in TASK-147:\n1. **Incomplete `clearKeys()` / `dispose()`**: Derived blind-index HMAC keys and asymmetric sender signing/verification keys remain in memory after session logout.\n2. **Uncaught cache decryption error**: When a cached encrypted payload cannot be decrypted (e.g., after key rotation or user logout), the decryption failure propagates uncaught instead of invalidating the stale cache entry.\n3. **Duplicate `strict` key lookup**: `strict` verification invokes user-supplied `keyProvider` callbacks twice per envelope.

---

## 2. Scope & Requirements

- Extend `AEncryptionProvider.ts` and `CKeyManager` key caches so `clearKeys()` and `dispose()` purge blind-index and signature key state.
- Guard cache read decryption in `RequestProvider.ts` to evict unreadable entries and re-fetch/recover cleanly, and deduplicate `strict` key resolution.

---

## 3. Acceptance Criteria

- [x] Zeroize and clear derived blind-index HMAC keys and signing/verification key references in clearKeys() and dispose().
- [x] Catch cache decryption errors in RequestProvider / CacheProvider, evict the undecryptable cached entry, and fall back cleanly instead of throwing uncaught errors.
- [x] Eliminate redundant keyProvider invocation during strict envelope verification so async key callbacks run once per envelope.
- [x] Add unit tests covering logout key cleanup, rotated-key cache eviction fallback, and single keyProvider execution in strict mode.
