# [TASK-160] Fix SSR context resolver failing silently and leaking setup-time requests across requests

- **Status**: `[x] CLOSED`
- **Priority**: `P1 (High)`
- **Target Milestone**: `v0.5.0-opensource`
- **Related Tasks**: TASK-159
- **Assignee**: Unassigned
- **Created At**: 2026-11-26T01:50:50.288Z
- **Updated**: 2026-11-27
- **Closed At**: 2026-11-27T04:35:01.047Z

---

## 1. Objective

1. Single `try` block in context resolver: The SSR context resolver wraps all steps in a single `try` block. When the Nuxt composable throws, execution never reaches the `AsyncLocalStorage` fallback step.
2. Setup-time request leaked across requests: The request captured at provider setup time is reused in subsequent requests. In testing, a long-lived provider instance (such as a module-level singleton) forwarded the first user's cookie on a subsequent contextless request.

---

## 2. Scope & Requirements

- `requestIdentityHelpers.ts:143-174`
- `ADataProvider.ts:329-336`
- `RequestProvider.ts:92, 278`

---

## 3. Notes

Wave 3 (SSR & Request Isolation) — Ensure module-level or setup-captured SSR contexts/cookies never persist across requests and isolate each resolver fallback step in its own `try/catch`.

---

## 4. Acceptance Criteria

- [x] Wrap each context resolver step in its own try/catch block so a Nuxt composable error does not skip AsyncLocalStorage resolution.
- [x] Stop reusing the setup-time captured request across subsequent requests.
- [x] Add SSR tests covering module-level singleton providers and ensuring cookies/identities never leak between requests.
