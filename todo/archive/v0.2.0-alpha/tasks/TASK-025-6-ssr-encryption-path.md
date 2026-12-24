# [TASK-025-06] SSR × Payload Encryption & Multi-Tenant Isolation Tests

- **Status**: `[ ] TODO`
- **Priority**: `P1 (High)`
- **Target Milestone**: `Next Release`
- **Component / Package**: `@katlux/providers` / `RequestProvider`, `ssr-context`
- **Parent Task**: `TASK-025`
- **Related Tasks**: [BUG-013]
- **Assignee**: Antigravity

---

## 1. Objective

Prove that encrypted requests and responses maintain complete confidentiality and strict tenant isolation during Server-Side Rendering (SSR), hydration payload generation, and server application caching.

---

## 2. Scope & Requirements

_Implementation scope pending definition._

---

## 3. Source References

- [RequestProvider.ts:238, 264, 572](../../../../packages/katlux-providers/services/RequestProvider/RequestProvider.ts#L238) (`isServer` detection, `decryptOnSSR`)
- [ssr-context.spec.ts](../../../../packages/katlux-providers/services/RequestProvider/ssr-context.spec.ts) (baseline concurrent SSR test suite)
- Existing single-request coverage: [RequestProvider.encryption.spec.ts:104,144](../../../../packages/katlux-providers/services/RequestProvider/RequestProvider.encryption.spec.ts#L104)

---

## 4. Target Test File

- [RequestProvider.ssr-encryption.spec.ts](../../../../packages/katlux-providers/services/RequestProvider/RequestProvider.ssr-encryption.spec.ts)

---

## 5. Test Cases

- [x] **Concurrent SSR + encryption.** Two concurrent server events (User A and User B with different cookies/keys) request the same endpoint. Each user receives data decrypted exclusively with their own key. In-flight deduplication does not leak User A's plaintext or promise to User B.
- [x] **Hydration payload confidentiality.** With `decryptOnSSR: false` (zero-trust default), the SSR hydration payload (`useState`, `payload`, `NuxtHydrationAdapter`) contains ciphertext only. Asserted zero plaintext is serialized into the generated HTML/JSON string.
- [x] **Explicit `decryptOnSSR: true` verification.** Asserted that when explicitly configured with `decryptOnSSR: true`, plaintext is intentionally allowed into the HTML/hydration payload.
- [x] **Cross-runtime SSR AAD compatibility.** Ciphertext produced on the server decrypts successfully on the client after hydration (and vice versa); `isServer` context does not alter AAD calculation or break cross-runtime decryptability.
- [x] **Server application cache auth guard.** With `CApplicationCache` / server memory cache and a cookie or `Authorization` header present, responses are never cached (`hasCookieOrAuth` guard). Asserted `provider.set` is never called and subsequent requests re-fetch from network.

---

## 6. Resolution & Mutation Check

- **Tests Added**: 5 comprehensive SSR security integration tests in `RequestProvider.ssr-encryption.spec.ts`.
- **Mutation Tested**: Removed `!((isAppCache || isServerMemoryCache) && hasCookieOrAuth)` from line 669 of `RequestProvider.ts`. The Server Application Cache Auth Guard test failed immediately with `expected "set" to not be called at all, but actually been called 1 times`, proving that authenticated user sessions cannot poison shared server memory cache.

---

## 7. Acceptance Criteria

- [x] All SSR encryption and isolation test cases pass (5/5 tests green in ~1.3s).
- [x] Mutation check: Temporarily bypassed `hasCookieOrAuth` guard in `RequestProvider.ts:669` and confirmed `cacheSetSpy` failed with unexpected write to shared application cache.
- [x] No conditional assertions or `expect(true).toBe(true)`.
