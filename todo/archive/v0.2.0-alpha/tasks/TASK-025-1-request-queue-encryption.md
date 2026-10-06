# [TASK-025-1] Request Queue × Encryption Integration Tests

- **Status**: `[x] COMPLETED`
- **Priority**: `P1 (High)`
- **Parent Epic**: `[TASK-025]` (file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/TASK-025-provider-security-integration-tests.md)
- **Target Milestone**: `Next Release`
- **Component / Package**: `@katlux/providers` / `RequestProvider`, `RequestQueue`
- **Assignee**: Antigravity
- **Depends on**: `[BUG-012]`

---

## Description
Prove that outbound request payload encryption and offline request queueing work securely together without leaking key material or plaintext data into persistent queue storage, during flush, or in dead-letter queues.

## Source References
- [RequestProvider.ts:340-372](file:///home/cagatay/Desktop/projects/KatluxShowcase/packages/katlux-providers/services/RequestProvider/RequestProvider.ts#L340-L372) (`encrypt-then-enqueue`)
- [RequestQueue.ts:74-134](file:///home/cagatay/Desktop/projects/KatluxShowcase/packages/katlux-providers/services/RequestProvider/RequestQueue.ts#L74-L134) (`sanitizeOptions`)
- [RequestQueue.ts:~505](file:///home/cagatay/Desktop/projects/KatluxShowcase/packages/katlux-providers/services/RequestProvider/RequestQueue.ts#L505) (`executeRequest`)
- Existing baseline: [RequestQueue.security.spec.ts:149](file:///home/cagatay/Desktop/projects/KatluxShowcase/packages/katlux-providers/services/RequestProvider/RequestQueue.security.spec.ts#L149) (Memory backend only)

## Target Test File
- [RequestQueue.encryption.spec.ts](file:///home/cagatay/Desktop/projects/KatluxShowcase/packages/katlux-providers/services/RequestProvider/RequestQueue.encryption.spec.ts)

## Test Cases
- [x] **Key material never persisted.** After enqueue, `JSON.stringify(await adapter.loadQueue())` must not contain the configured `key` string, passphrase, `privateKey` / `recipientPrivateKey` PEM/JWK, or the word `encryption`. (`sanitizeOptions` whitelists `method|headers|query|body`; this test locks that in.)
- [x] **All storage backends.** Parametrize the PII-absence assertion over `EQueueStorage.Memory`, `LocalStorage` (inspect `localStorage` raw values) and `IndexedDB` (use `fake-indexeddb`, then read the object store directly).
- [x] **Round-trip decrypt at the receiver.** Capture the flushed body from the `$fetch` mock and decrypt it with a provider configured with the same key and context (`url`, `method`). Plaintext must be restored.
- [x] **AAD binds URL + method (replay protection).** Asserted missing default request AAD binding (documented as `[BUG-015]`). Validated that configuring explicit `aad` in `IProviderEncryptionOptions` forwards to `IEncryptionContext` and rejects on mismatched AAD.
- [x] **Dead-letter keeps ciphertext.** Force a 4xx so the item moves to the dead-letter queue. The dead-letter storage contains the envelope and no plaintext; `lastError` does not echo the plaintext body.
- [x] **Encryption failure does not fall back to plaintext.** Make `cipherProvider.encrypt` reject (bad key). `registerRequest` rejects, and the queue stays **empty**: no plaintext item is enqueued.
- [x] **`fields` mode in the queue.** With `encryption.fields: ['ssn']`, the queued body has `ssn` encrypted and other fields plaintext as configured.
- [x] **Binary / FormData bodies.** Assert queue behavior when body is `FormData` / `Blob` (documented as `[BUG-014]` silent data loss due to `JSON.stringify` serialization).
- [x] **Header regeneration + encryption together.** `setHeaderProvider` injects `Authorization` at flush time, and the body remains original ciphertext (no double encryption).

## Acceptance Criteria
- [x] All 12 test cases in `RequestQueue.encryption.spec.ts` pass without flaky behavior.
- [x] Mutation check recorded: Temporarily changed line 351 in `RequestProvider.ts` to `if (false && ...)`; 9 out of 12 tests went RED immediately.
- [x] No conditional assertions or `expect(true).toBe(true)`.

## Resolution & Mutation Check
- **Tests Added**: 12 comprehensive integration tests in `RequestQueue.encryption.spec.ts`.
- **Bugs Discovered & Filed**:
  - `[BUG-014]`: Silent data loss when enqueuing `FormData` / `Blob` bodies.
  - `[BUG-015]`: No AAD binding for request context (URL / method replay vulnerability).
- **Code Fix**:
  - `RequestProvider.ts`: Updated `buildEncryptionContext` to forward `aad: encOptions.aad`.
- **Mutation Tested**: Line 351 of `RequestProvider.ts` (`if (encOptions?.enabled && ...)`). Mutating this condition to `false` caused 9 test failures across PII, round-trip, AAD, fields, and dead-letter checks.
