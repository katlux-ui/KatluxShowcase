# [TASK-211] SECURITY: Restrict hmacKey search token generation to explicitly indexed fields

- **Status**: `[x] CLOSED`
- **Priority**: `P1 (High)`
- **Target Milestone**: `v0.5.0-alpha`
- **Component / Package**: `@katlux/providers`
- **Type**: `Security`
- **Assignee**: Unassigned
- **Created At**: 2026-11-26T02:13:35.219Z
- **Updated**: 2026-12-11
- **Closed At**: 2026-12-11T10:46:54.045Z

---

## 1. Objective

Defining `hmacKey` currently causes search token generation for every encrypted field indiscriminately, unnecessarily leaking frequency/trigram metadata on sensitive non-searchable fields and inflating client/server indexing cost.

---

## 2. Scope & Requirements

- packages/katlux-providers encrypted search indexing and field configuration

---

## 3. Notes

Split from draft TASK-155 item 5 (Security #1 + Performance win).

---

## 4. Notes

Wave 4 (SSE Query Capability Matrix) — Searchable tokens (`_bidx`, `_trigrams`, `_bucket`) must be strictly opt-in per field.

---

## 5. Acceptance Criteria

- [x] Only generate blind-index or trigram tokens for fields explicitly opted into indexing rather than every encrypted field when hmacKey is configured
- [x] Unindexed encrypted fields remain pure randomized AEAD ciphertext with zero companion search tokens
- [x] Add unit tests verifying selective field indexing when hmacKey is present
- [x] Remove the automatic loop over encryption.fields in outboundFilter.ts:119-130 when hmacKey is provided so both Priority-1 metadata leakage and Priority-4 redundant HMAC/trigram CPU and memory overhead are eliminated.
