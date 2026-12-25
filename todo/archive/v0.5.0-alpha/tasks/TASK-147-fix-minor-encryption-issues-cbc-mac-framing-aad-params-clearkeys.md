# [TASK-147] Fix minor encryption issues (CBC MAC framing, AAD params, clearKeys, strict lookup, stream key heuristic, etc.)

- **Status**: `[x] CLOSED`
- **Priority**: `P1 (High)`
- **Target Milestone**: `v0.5.0-alpha`
- **Component / Package**: providers
- **Type**: `Security`
- **Related Tasks**: TASK-147-01, TASK-147-02, TASK-147-03
- **Assignee**: Unassigned
- **Created At**: 2026-11-26T01:45:40.850Z
- **Updated**: 2026-11-26

---

## 1. Objective

Batch of minor security and reliability issues identified during evaluation:
1. **CBC MAC framing ambiguity**: An envelope with AAD presented as without AAD passes MAC verification and fails on padding instead.
2. **Field envelope request-context binding**: When request-context binding is enabled, field-level envelopes are bound to HTTP method and URL, so data written via `POST` cannot be read via `GET`.
3. **AAD query parameter stripping**: AAD still drops `cb`, `timestamp`, `_`, and `_t` query parameters.
4. **Stream cipher raw key heuristic**: 43–44 character base64-looking strings are silently treated as raw keys in the stream cipher.
5. **`clearKeys()` incomplete**: `clearKeys()` leaves index keys and signature keys behind.
6. **Uncaught cache decryption error**: If a cached record cannot be decrypted, the error is not caught.
7. **Redundant key function call in `strict` mode**: `strict` verification calls the user's key lookup function one extra time per envelope.
8. **Non-atomic `localStorage` pinning**: Compare-and-set in the `localStorage` key pinning store is not atomic.

---

## 2. Scope & Requirements

Encryption providers, stream cipher, AAD helpers, key manager, and `localStorage` pinning store.

---

## 3. Notes

Split into single-concern `v0.5.0-opensource` subtasks per `rules.md` and Priority-1 Security triage:\n- `TASK-147-01`: AES-CBC HMAC framing ambiguity & stream cipher 43-44 char raw-key heuristic\n- `TASK-147-02`: `clearKeys()`/`dispose()` index & signing key zeroization, cache decrypt error eviction, and single `strict` key lookup\n- `TASK-147-03`: Separate outer transport `bindRequestContextAad` from persisted field envelopes (`POST`->`GET` bug), preserve AAD query params, and harden `CLocalStorageKeyPinningStore`

---

## 4. Subtasks

- [x] **TASK-147-01**: SECURITY: Fix AES-CBC HMAC framing ambiguity and stream cipher raw-key heuristic (`[x] CLOSED`)
- [x] **TASK-147-02**: SECURITY: Clear index and signing keys on logout and handle cache decrypt failures (`[x] CLOSED`)
- [x] **TASK-147-03**: Fix request-context AAD field binding on POST-to-GET and harden AAD URL & pinning store (`[x] CLOSED`)

---

## 5. Acceptance Criteria

- [ ] Fix all 8 minor issues listed in the problem description with appropriate unit tests for each.
