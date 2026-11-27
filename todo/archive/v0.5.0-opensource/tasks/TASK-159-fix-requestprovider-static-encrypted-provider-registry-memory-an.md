# [TASK-159] Fix RequestProvider static encrypted provider registry memory and cross-user leak

- **Status**: `[x] CLOSED`
- **Priority**: `P1 (High)`
- **Target Milestone**: `v0.5.0-opensource`
- **Related Tasks**: TASK-160
- **Assignee**: Unassigned
- **Created At**: 2026-11-26T01:50:49.606Z
- **Updated**: 2026-11-27
- **Closed At**: 2026-11-27T04:16:26.379Z

---

## 1. Objective

`RequestProvider._activeProvidersWithEncryption` holds strong references to every encrypted provider instance with no removal/cleanup mechanism (e.g., 50 setups → 50 entries).
In SSR, every encrypted API provider remains in memory along with its key settings and captured request. Furthermore, if no encryptor is found, it falls back to "any user's newest provider", creating a cross-user security/isolation leak.

---

## 2. Scope & Requirements

- `RequestProvider.ts:30-48, 145`

---

## 3. Notes

Wave 3 (SSR & Request Isolation) — Eliminate process-static cross-user encryptor fallback in `RequestProvider._activeProvidersWithEncryption`; coordinate with `TASK-160` for strict zero-singleton SSR request isolation.

---

## 4. Acceptance Criteria

- [x] Remove or replace strong static references in RequestProvider._activeProvidersWithEncryption (e.g., WeakRef / FinalizationRegistry, explicit dispose()/destroy(), or request-scoped registry).
- [x] Eliminate the fallback to "any user's newest provider" when no encryptor is found.
- [x] Verify no memory or cross-request/cross-user key/request leaks occur in SSR.
