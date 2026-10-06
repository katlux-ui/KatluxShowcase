# TASK-023: Session Security and Cache Strategies

- **Status**: `[x] COMPLETED`
- **Priority**: `P1 (High)`
- **Target Milestone**: `Next Release`
- **Component / Package**: `@katlux/providers`, `@katlux/toolkit`
- **Assignee**: Antigravity

## Outcome / Scope Decision

The original plan introduced a dedicated `CSessionManager` facade. On review it was removed as unnecessary:

- It had **no consumers** and duplicated what the cache adapters already provide (`ECacheStrategy` already selects `Cookie` / `BrowserSession` / `LocalStorage` / `Memory` for any provider).
- Its CSRF token lived in a per-instance field; as a server singleton it would have been **shared across users**, and the token was never delivered to the client, so validation could not work in a real request flow.
- Its CSP builder only produced a header string that Nuxt `routeRules` already handles.

The security-relevant behaviour was kept where it belongs: as **options on the existing cache adapter** (`CCookieCache`).

## Objectives

1. **XSS & Security Setup:**
   - [x] Cookie flags are configurable on `CCookieCache`: `sameSite` (default `lax`), `secure` (auto-detected from the request protocol; explicit override supported), `httpOnly` (default `true`, server writes only — browsers cannot set HttpOnly from `document.cookie`), `path`. Covered by `CCookieCache.options.spec.ts`.
   - [x] CSRF: `SameSite` is the built-in baseline. Token-based CSRF and CSP are documented as app/server setup (Nuxt `routeRules`, `nuxt-security`) in the `katlux-config` skill rather than shipped as library code.
   - [x] **Sanitization:** Enhanced `sanitizeHtml()` (`packages/katlux-toolkit/src/runtime/utils/sanitize.ts`) to handle delimiter evasion (`<svg/onload=...>`, `<image/onerror=...>` with slash separators), HTML entity normalization (`&#x6A;avascript:`), dangerous URI scheme filtering (`javascript:`, `vbscript:`, `data:text/html`, `data:image/svg+xml`), and forbidden elements (`form`, `input`, `button`, `textarea`, `style`, `meta`, `link`).

2. **Session Cache Strategy Parameter:**
   - [x] Already satisfied by the existing `cacheStrategy: ECacheStrategy` option on providers; no new abstraction needed.

3. **Documentation & AI Skills Updates:**
   - [x] `katlux-providers` skill: *Cookie Security Options* section, plus guidance not to store credentials in client-readable caches.
   - [x] `katlux-config` skill: *Security & CSP Standards* section.

4. **Testing:**
   - [x] `CCookieCache.options.spec.ts` (client + server flag behaviour, protocol auto-detection).
   - [x] `sanitize.spec.ts` (comprehensive XSS vector coverage including slash delimiters, entity encoding, and dangerous tags).

## Side fix

An earlier iteration hardcoded `Secure=true` as the `CCookieCache` default. `CServerSessionCache` stores its `_session_id` through that cache, so browsers would have silently dropped it over plain HTTP. `secure` is now auto-detected instead.
