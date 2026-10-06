# [BUG-010] RequestQueue Unhandled Promise Rejection on Capacity Limit

- **Status**: `[x] COMPLETED`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `Next Release`
- **Component / Package**: `@katlux/providers` / `RequestQueue`
- **Assignee**: Antigravity

---

## Description
When the `deadLetterQueue` reaches `MAX_DEAD_LETTER_SIZE`, `moveToDeadLetter` throws an explicit Error ("Dead-letter queue reached capacity..."). Because `moveToDeadLetter` is awaited inside a `catch` block during queue flushing (`flushQueue` and `flushOne`), this newly thrown Error is uncaught. If a background interval or global event listener (like `window.addEventListener('online', ...)`) triggers the queue flush without its own `.catch()`, this results in an Unhandled Promise Rejection, which might halt queue processing or crash SSR/Node.js environments.

---

## Proposed Fix
- [x] Implement a safe error handler wrapping `moveToDeadLetter` invocations, or ensure `flushAll` and `flushOne` catch and emit these fatal capacity errors through a dedicated event/callback (e.g. `_onQueueFatalError`) rather than throwing natively unhandled promises into the void.

---

## Resolution
- Added `RequestQueue.onError()` and `RequestQueue.onQueueFatalError()` hooks.
- Wrapped `moveToDeadLetter` invocations inside `flushAll()` and `flushOne()` with safe error capture that emits fatal capacity errors to `_onError` and logs to `console.error` without throwing unhandled promise rejections.
- Relocated dead-letter capacity check before queue filtering in `moveToDeadLetter` to guarantee operations are not dropped from pending queue when dead-letter store is full.
- Added comprehensive unit tests in `RequestQueue.spec.ts`.

