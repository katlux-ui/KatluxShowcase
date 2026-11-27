# [TASK-143] Fix undecryptable RequestQueue records being treated as network errors and blocking the queue forever

- **Status**: `[x] CLOSED`
- **Priority**: `P1 (High)`
- **Target Milestone**: `v0.5.0-opensource`
- **Component / Package**: providers
- **Type**: `Security`
- **Related Tasks**: TASK-142
- **Assignee**: Unassigned
- **Created At**: 2026-11-26T01:45:37.916Z
- **Updated**: 2026-11-26
- **Closed At**: 2026-11-26T19:12:40.779Z

---

## 1. Objective

An undecryptable record in `RequestQueue` is treated as a "network error" and blocks the queue indefinitely.

After a page reload—if the encryption provider is not yet registered, if `baseAad` was used, or if the request-context-bound query contains a `Date`—the queued record cannot be decrypted. The resulting error is handled as a network error: the retry count increments, but the record never moves to the dead-letter queue. In testing, an unrelated, unencrypted record behind it failed to send across 5 consecutive flushes. Additionally, legacy-format records containing keys are not cleaned up on startup.

---

## 2. Scope & Requirements

`RequestQueue.ts:235, 395-422`, `RequestProvider.ts:32-48`

---

## 3. Notes

Elevated from `post-opensource` to `v0.5.0-opensource` (Wave 3) — Legacy queue records containing plaintext keys must be purged on startup before open-source release, and undecryptable entries must dead-letter deterministically instead of bricking RequestQueue.

---

## 4. Acceptance Criteria

- [x] Distinguish decryption/serialization failures from transient network errors so undecryptable records do not block the queue indefinitely (e.g., move to dead-letter or handle deterministically).
- [x] Clean up legacy-format records containing keys on startup.
- [x] Ensure subsequent unrelated/unencrypted records in the queue can still be flushed.
