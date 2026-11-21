# [TASK-122] Reduce Cloudflare Workers / Pages Functions daily request volume

- **Status**: `[ ] TODO`
- **Priority**: `P1 (High)`
- **Type**: `Optimization`
- **Assignee**: Unassigned
- **Created At**: 2026-11-21T00:16:55.422Z

---

## 1. Objective

Cloudflare is warning that the account has reached 75% of its daily request limit (100,000/day on Free plan) for Workers and/or Pages Functions. We need to reduce unnecessary Function invocations from the project side.

---

## 2. Scope & Requirements

- Review `nuxt.config.ts` Nitro/Cloudflare configuration and `routeRules` for edge caching / prerendering
- Inspect generated `_routes.json` (or Nitro Cloudflare config) to ensure static assets bypass Functions
- Audit client-side polling, watchers, and fetch retry behavior
- Add `Cache-Control` headers to cacheable server endpoints

---

## 3. Acceptance Criteria

- [ ] Audit nuxt.config.ts and Nitro routeRules to cache eligible SSR pages and API routes at the edge
- [ ] Verify Cloudflare Pages _routes.json excludes static assets (/_nuxt/*, images, fonts, etc.) from Function invocations
- [ ] Audit client-side data fetching, polling, and error-retry logic for runaway request loops
- [ ] Add Cache-Control headers to static/semi-static server API endpoints where appropriate
