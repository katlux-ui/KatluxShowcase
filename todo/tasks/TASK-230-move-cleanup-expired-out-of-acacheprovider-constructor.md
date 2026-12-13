# [TASK-230] Move cleanupExpired() invocation out of ACacheProvider constructor into concrete subclasses

- **Status**: `[x] CLOSED`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `post-opensource`
- **Component / Package**: `@katlux/providers` (`packages/katlux-providers/services/CacheProvider/**`)
- **Type**: `Refactor / Architecture`
- **Assignee**: Unassigned
- **Created At**: 2026-11-29T04:55:00.000Z
- **Updated**: 2026-12-12
- **Closed At**: 2026-12-12T03:37:33.993Z

---

## 1. Objective

Remove the abstract method call `this.cleanupExpired()` from `ACacheProvider`'s `constructor()` and move initialization-time cleanup (where appropriate) into each concrete `ACacheProvider` subclass after its own fields and configuration are initialized.

Calling an abstract method inside a base class constructor runs before subclass field initializers and constructor parameters execute (e.g., `CCookieCache.configure(options)` and `CIndexedDBCache` `storeName` setup have not run yet when `super()` invokes `this.cleanupExpired()`), and fires an unawaited async call from `constructor()`.

---

## 2. Scope & Requirements

- `packages/katlux-providers/services/CacheProvider/ACacheProvider.ts`
- Concrete subclasses:
  - `CMemoryCache.ts`
  - `CLocalStorageCache.ts`
  - `CIndexedDBCache.ts`
  - `CCookieCache.ts`
  - `CApplicationCache.ts`
  - `CServerSessionCache.ts`
- Affected unit tests under `packages/katlux-providers/tests/CacheProvider/**`

---

## 3. Acceptance Criteria

- [x] `ACacheProvider` no longer invokes abstract `this.cleanupExpired()` inside its base constructor
- [x] Each concrete `ACacheProvider` subclass handles its own initialization cleanup safely after subclass fields and options are initialized (with unhandled rejection safety where async)
- [x] Unit tests under `packages/katlux-providers/tests/CacheProvider/**` verify subclass initialization cleanup behavior without relying on base-constructor virtual dispatch
- [x] Full unit test suite (`npm run ai:test`) and `npm run ai:check` pass
