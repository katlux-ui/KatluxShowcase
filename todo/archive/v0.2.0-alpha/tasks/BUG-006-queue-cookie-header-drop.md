# [BUG-006] RequestQueue Programmatic Cookie Header Drop

- **Status**: `[x] COMPLETED`
- **Priority**: `P2 (High)`
- **Target Milestone**: `Next Release`
- **Component / Package**: `@katlux/providers` / `RequestProvider`
- **Assignee**: Antigravity

---

## Description
During a queue flush, `RequestQueue.ts` attempts to explicitly set `headers['cookie'] = document.cookie` for requests.
The Fetch API strictly forbids programmatically setting the `Cookie` and `Host` headers for security reasons. Browsers will silently drop this header when the fetch executes, resulting in the server rejecting the queued offline request as unauthenticated.

---

## Proposed Fix
- [x] Remove the explicit `headers['cookie']` injection block in `RequestQueue.ts`.
- [x] Ensure that fetch options correctly specify `credentials: 'include'` (or `'same-origin'`) so the browser automatically attaches the necessary cookies during the flush.

---

## Technical Notes
- Ensure cross-origin offline requests still correctly forward credentials if CORS is configured.
