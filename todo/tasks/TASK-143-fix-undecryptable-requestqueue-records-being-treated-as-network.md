# [TASK-143] Fix undecryptable RequestQueue records being treated as network errors and blocking the queue forever

- **Status**: `[ ] TODO`
- **Priority**: `P1 (High)`
- **Target Milestone**: `post-opensource`
- **Component / Package**: providers
- **Assignee**: Unassigned
- **Created At**: 2026-11-26T01:45:37.916Z
- **Updated**: 2026-11-26

---

## 1. Objective

An undecryptable record in `RequestQueue` is treated as a "network error" and blocks the queue indefinitely.

After a page reload—if the encryption provider is not yet registered, if `baseAad` was used, or if the request-context-bound query contains a `Date`—the queued record cannot be decrypted. The resulting error is handled as a network error: the retry count increments, but the record never moves to the dead-letter queue. In testing, an unrelated, unencrypted record behind it failed to send across 5 consecutive flushes. Additionally, legacy-format records containing keys are not cleaned up on startup.

---

## 2. Scope & Requirements

`RequestQueue.ts:235, 395-422`, `RequestProvider.ts:32-48`

---

## 3. Acceptance Criteria

- [ ] Distinguish decryption/serialization failures from transient network errors so undecryptable records do not block the queue indefinitely (e.g., move to dead-letter or handle deterministically).
- [ ] Clean up legacy-format records containing keys on startup.
- [ ] Ensure subsequent unrelated/unencrypted records in the queue can still be flushed.
