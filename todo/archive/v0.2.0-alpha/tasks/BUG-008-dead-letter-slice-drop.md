# [BUG-008] Dead-Letter Queue Forcefully Slices Oldest Items

- **Status**: `[x] COMPLETED`
- **Priority**: `P3 (Medium)`
- **Target Milestone**: `Next Release`
- **Component / Package**: `@katlux/providers` / `RequestProvider`
- **Assignee**: Antigravity

---

## Description
When the `deadLetterQueue` reaches its maximum capacity (`MAX_DEAD_LETTER_SIZE`), it logs a `console.warn` but immediately proceeds to execute `.slice(1)`.
This forcefully drops the oldest permanently failed request from memory. In enterprise applications, silently deleting a failed offline mutation without explicit user intervention or server-side logging can lead to untraceable data loss.

---

## Proposed Fix
- [x] Determine a safer strategy for dead-letter capacity. 
- [x] Consider persisting evicted dead-letter items to a long-term local indexed table, or halting the enqueue process and demanding user action ("Queue full, please resolve errors").

---

## Technical Notes
- The current implementation is in `RequestQueue.ts` under `moveToDeadLetter`.
