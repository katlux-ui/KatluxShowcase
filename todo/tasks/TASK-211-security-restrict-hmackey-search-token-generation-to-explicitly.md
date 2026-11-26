# [TASK-211] SECURITY: Restrict hmacKey search token generation to explicitly indexed fields

- **Status**: `[ ] TODO`
- **Priority**: `P1 (High)`
- **Target Milestone**: `v0.5.0-opensource`
- **Component / Package**: `@katlux/providers`
- **Type**: `Security`
- **Assignee**: Unassigned
- **Created At**: 2026-11-26T02:13:35.219Z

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

## 4. Acceptance Criteria

- [ ] Only generate blind-index or trigram tokens for fields explicitly opted into indexing rather than every encrypted field when hmacKey is configured
- [ ] Unindexed encrypted fields remain pure randomized AEAD ciphertext with zero companion search tokens
- [ ] Add unit tests verifying selective field indexing when hmacKey is present
