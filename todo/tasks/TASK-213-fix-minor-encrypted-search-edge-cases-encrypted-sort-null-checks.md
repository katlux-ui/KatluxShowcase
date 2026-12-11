# [TASK-213] Fix minor encrypted search edge cases (encrypted sort, null checks, post-normalization length)

- **Status**: `[x] CLOSED`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `v0.5.0-alpha`
- **Component / Package**: `@katlux/providers`
- **Type**: `Bugfix`
- **Assignee**: Unassigned
- **Created At**: 2026-11-26T02:13:35.410Z
- **Updated**: 2026-12-11
- **Closed At**: 2026-12-11T14:55:02.074Z

---

## 1. Objective

Three minor encrypted search edge cases remain: (1) sorting by an encrypted field is forwarded to the server as-is; (2) `== null` evaluates to an empty set and `!= null` evaluates to all rows; (3) the 3-character minimum length check for substring trigram queries runs before normalization instead of after.

---

## 2. Scope & Requirements

- packages/katlux-providers encrypted filter rewriting, search index normalization, and sort handling

---

## 3. Notes

Trimmed replacement for draft TASK-155 items 2, 3, and 6. Mandatory GET->POST switch rejected to preserve REST ease of use; item 5 split into dedicated security task; item 7 merged into TASK-146; client indexing micro-optimization deferred.

---

## 4. Notes

Elevated from `post-opensource` to `v0.5.0-opensource` (Wave 4 — SSE Query Capability Matrix; required by `TASK-217` Phase 2) to enforce explicit server sort rejection on unindexed encrypted fields, deterministic null semantics, and post-normalization trigram length checks.

---

## 5. Acceptance Criteria

- [x] Reject or safely handle server-side sorting on unindexed encrypted fields instead of forwarding raw ciphertext sorts to the server
- [x] Fix == null and != null filter evaluation on encrypted fields
- [x] Apply the 3-character trigram minimum length check after string normalization rather than before
- [x] Add unit tests covering all three encrypted search edge cases
