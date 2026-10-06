# [BUG-001] Cross-User Key Confusion on SSR & PBKDF2 Cache DoS

- **Status**: `[x] COMPLETED`
- **Priority**: `P1 (Critical)`
- **Target Milestone**: `Next Release`
- **Component / Package**: `@katlux/providers` / `CWebCryptoEncryptionProvider`
- **Assignee**: Antigravity

---

## Description
The cache key for derived cryptographic keys is currently generated using `getKeyIdentifier(keyProvider)`. Because `keyProvider` is often passed as a function (e.g., `key: () => useAuth().getSessionSecret()`), `getKeyIdentifier` assigns a WeakMap ID based on the function object's identity. 
In an SSR environment, all users hitting the same route share the same function reference. Thus, User B will incorrectly decrypt data using User A's cached derived key.
Additionally, PBKDF2 executes with 310k iterations. If the cache mechanism fails to properly share derived keys based on the raw passphrase, it leaves the server vulnerable to a CPU exhaustion DoS attack.

---

## Proposed Fix
- [x] Modify the caching mechanism in `cryptoUtils.ts` to key the cache using a hash of the **resolved** string (the actual secret passphrase), not the function reference.
- [x] Verify that distinct string values produce distinct cached keys on SSR.

---

## Technical Notes
- Take care to avoid leaking the raw passphrase in plaintext within cache keys or maps. Hash the resolved string before using it as a map key.
