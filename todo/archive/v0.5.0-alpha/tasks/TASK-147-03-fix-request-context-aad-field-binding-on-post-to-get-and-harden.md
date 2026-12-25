# [TASK-147-03] Fix request-context AAD field binding on POST-to-GET and harden AAD URL & pinning store

- **Status**: `[x] CLOSED`
- **Priority**: `P1 (High)`
- **Target Milestone**: `v0.5.0-alpha`
- **Component / Package**: @katlux/providers
- **Type**: `Bugfix`
- **Parent Task**: `TASK-147`
- **Assignee**: Unassigned
- **Created At**: 2026-11-26T13:59:12.617Z
- **Updated**: 2026-11-26
- **Closed At**: 2026-11-26T22:02:44.477Z

---

## 1. Objective

Context-binding and local pinning consistency issues from TASK-147:\n1. **Broken `POST`-to-`GET` field AAD binding**: When `bindRequestContextAad` is enabled with field-level encryption, field envelopes bind `req:POST:<url>` into AAD, making stored field ciphertexts permanently undecryptable when later read via `GET`.\n2. **Arbitrary AAD query parameter stripping**: URL normalization strips `cb`, `timestamp`, `_`, and `_t` parameters unconditionally, weakening request AAD binding.\n3. **Non-atomic `localStorage` pinning**: Compare-and-set in `CLocalStorageKeyPinningStore` lacks strict read-after-write / serialization guards.

---

## 2. Scope & Requirements

- Separate outer transport request-context AAD from persisted record/field AAD in `AEncryptionProvider.ts` and request AAD helpers.
- Preserve query parameters in AAD URL normalization by default and harden `CLocalStorageKeyPinningStore` state updates.

---

## 3. Acceptance Criteria

- [x] Apply bindRequestContextAad (HTTP method + normalized URL) exclusively to outer transport envelopes, never to persisted field-level envelopes.
- [x] Verify records encrypted via POST/PUT with field-level encryption and bindRequestContextAad enabled decrypt cleanly when fetched via GET.
- [x] Stop stripping cb, timestamp, _, and _t query parameters during AAD URL normalization unless explicitly configured.
- [x] Harden CLocalStorageKeyPinningStore compare-and-set validation against concurrent mutation/serialization races and add unit tests.
