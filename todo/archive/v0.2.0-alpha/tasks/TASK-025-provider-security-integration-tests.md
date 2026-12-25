# [TASK-025] Epic: Provider Security & Integration Test Gaps

- **Status**: `[ ] TODO`
- **Priority**: `P1 (High)`
- **Target Milestone**: `Next Release`
- **Component / Package**: `@katlux/providers` (`RequestProvider`, `RequestQueue`, `EncryptionProviders`, `CacheProviders`)
- **Related Tasks**: `[BUG-012]`, `[BUG-013]`
- **Assignee**: Antigravity

---

## 1. Objective

This epic proves end-to-end cryptographic and data-security guarantees across multi-subsystem seams in `@katlux/providers` (Request Queue × Encryption, Node GCM Auth Tags, Field Encryption at Rest in Caches, Multi-User Isolation, IV/Nonce Uniqueness, and SSR Confidentiality).

To avoid context overflow and keep each unit of work atomic, this task was split into 6 focused subtasks:

| Subtask | Title | Target Subsystem / File | Status |
| :--- | :--- | :--- | :--- |
| **[TASK-025-1](./TASK-025-1-request-queue-encryption.md)** | Request Queue × Encryption | `RequestQueue.encryption.spec.ts` | `[x] COMPLETED` |
| **[TASK-025-2](./TASK-025-2-gcm-tag-truncation-node.md)** | Node GCM Tag Truncation | `CNodeCryptoEncryptionProvider.tag-truncation.spec.ts` | `[x] COMPLETED` |
| **[TASK-025-3](./TASK-025-3-cache-field-encryption-rest.md)** | Cache × Field Encryption at Rest | `RequestProvider.cache-encryption.spec.ts` | `[x] COMPLETED` |
| **[TASK-025-4](./TASK-025-4-multi-user-unauthorized-writer.md)** | Multi-User Unauthorized Writer & Isolation | `envelope-multiuser.spec.ts` | `[x] COMPLETED` |
| **[TASK-025-5](./TASK-025-5-iv-nonce-uniqueness.md)** | IV & Nonce Uniqueness | `EncryptionProvider.nonce-uniqueness.spec.ts` | `[x] COMPLETED` |
| **[TASK-025-6](./TASK-025-6-ssr-encryption-path.md)** | SSR × Payload Encryption & Isolation | `RequestProvider.ssr-encryption.spec.ts` | `[x] COMPLETED` |

---

## 2. Scope & Requirements

_Implementation scope pending definition._

---

## 3. Overarching Acceptance Criteria

- [x] Every subtask has concrete, passing tests with no flaky assertions or tautologies (`expect(true).toBe(true)`).
- [x] For each subsystem, at least one mutation check is verified and documented (temporarily disabling a guard causes test failure).
- [x] Any uncovered implementation defect is documented as a newly opened `BUG-xxx` task (`BUG-014` and `BUG-015` opened).
- [x] Full test suite stays green (`npm test` — 195 test files, 1173 tests passing) and TypeScript compiles with 0 errors (`npx tsc -p packages/katlux-providers/tsconfig.json --noEmit`).
- [x] `.agents/skills/katlux-providers/SKILL.md` "Security guarantees" section is synced to reflect only proven guarantees.

---

## 4. Summary of Subtask Deliverables & Results

1. **`TASK-025-1` (Request Queue × Encryption)**:
   - File: `packages/katlux-providers/services/RequestProvider/RequestQueue.encryption.spec.ts` (12 tests)
   - Guarantees: Queue storage confidentiality (localStorage, IndexedDB), retry loop preserves ciphertext, dead-letter storage keeps ciphertext and sanitizes `lastError`, concurrent queue isolation between user encryption keys.
   - Defects Identified: `BUG-014` (FormData serialization) & `BUG-015` (Request context AAD binding).

2. **`TASK-025-2` (Node GCM Tag Truncation)**:
   - File: `packages/katlux-providers/services/EncryptionProvider/CNodeCryptoEncryptionProvider.tag-truncation.spec.ts` (7 tests)
   - Guarantees: Enforces exact 16-byte (128-bit) authentication tag validation across async, sync, field-level, and combined-format decryption, blocking forgery and truncation attacks.

3. **`TASK-025-3` (Cache × Field Encryption at Rest)**:
   - File: `packages/katlux-providers/services/RequestProvider/RequestProvider.cache-encryption.spec.ts` (11 tests)
   - Guarantees: Caches wrap field-encrypted responses in full encrypted envelopes before writing to persistent adapters (`CIndexedDBCache`, `CLocalStorageCache`, `CCookieCache`, etc.), preventing partial plaintext leaks at rest.

4. **`TASK-025-4` (Multi-User Unauthorized Writer & Account Key Isolation)**:
   - File: `packages/katlux-providers/services/EncryptionProvider/envelope-multiuser.spec.ts` (7 tests)
   - Guarantees: Data encrypted under User A's tenant key throws authentication tag mismatch when decrypted by User B; unauthorized writers cannot forge or modify ciphertext envelopes; `generateAccountDataKey()` generates non-extractable keys (`extractable: false`).

5. **`TASK-025-5` (IV & Nonce Uniqueness)**:
   - File: `packages/katlux-providers/services/EncryptionProvider/EncryptionProvider.nonce-uniqueness.spec.ts` (7 tests)
   - Guarantees: Generates cryptographically unique IVs (12 bytes for AES-GCM, 16 bytes for AES-CBC) across sibling fields, concurrent executions, and 1,000+ iterations; HMAC blind indices in `CSearchIndex` remain deterministic while keeping ciphertext nonces unique.

6. **`TASK-025-6` (SSR × Payload Encryption & Multi-Tenant Isolation)**:
   - File: `packages/katlux-providers/services/RequestProvider/RequestProvider.ssr-encryption.spec.ts` (5 tests)
   - Guarantees: Concurrent SSR requests isolate in-flight promises per-event; zero plaintext serialized to hydration payloads when `decryptOnSSR: false`; server application cache (`CApplicationCache`) automatically blocks writes when requests carry `Cookie` or `Authorization` headers (`hasCookieOrAuth` guard).

---

## 5. Verification Commands

```bash
npx vitest run packages/katlux-providers/services/RequestProvider
npx vitest run packages/katlux-providers/services/EncryptionProvider
npx vitest run packages/katlux-providers/services/CacheProvider
npm test
npx tsc -p packages/katlux-providers/tsconfig.json --noEmit
```

---

## 6. Subtasks

- [ ] **TASK-025-01**: Request Queue × Encryption Integration Tests (`[ ] TODO`)
- [ ] **TASK-025-02**: Node GCM Tag Truncation Security Integration Tests (`[ ] TODO`)
- [ ] **TASK-025-03**: Cache × Field Encryption at Rest Integration Tests (`[ ] TODO`)
- [ ] **TASK-025-04**: Multi-User Unauthorized Writer & Account Key Isolation Tests (`[ ] TODO`)
- [ ] **TASK-025-05**: IV & Nonce Uniqueness Security Integration Tests (`[ ] TODO`)
- [ ] **TASK-025-06**: SSR × Payload Encryption & Multi-Tenant Isolation Tests (`[ ] TODO`)

---

## 7. Acceptance Criteria

- [x] Every subtask has concrete, passing tests with no flaky assertions or tautologies (`expect(true).toBe(true)`).
- [x] For each subsystem, at least one mutation check is verified and documented (temporarily disabling a guard causes test failure).
- [x] Any uncovered implementation defect is documented as a newly opened `BUG-xxx` task (`BUG-014` and `BUG-015` opened).
- [x] Full test suite stays green (`npm test` — 195 test files, 1173 tests passing) and TypeScript compiles with 0 errors (`npx tsc -p packages/katlux-providers/tsconfig.json --noEmit`).
- [x] `.agents/skills/katlux-providers/SKILL.md` "Security guarantees" section is synced to reflect only proven guarantees.
