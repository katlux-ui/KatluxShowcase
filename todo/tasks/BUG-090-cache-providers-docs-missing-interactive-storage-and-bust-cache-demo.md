# BUG-090: Cache Providers Showcase Pages Missing Interactive Storage & Cache-Busting Controls

| Metadata | Details |
| :--- | :--- |
| **Status** | `[x] CLOSED` (Resolved `2026-11-14`) |
| **Priority** | `P2` (Showcase Parity / Documentation Gap) |
| **Package** | `apps/showcase` |
| **Subsystem** | `/providers/cache/*` (`/client-side/memory`, `local-storage`, `indexed-db`, `cookie`, `/server-side/session`) |
| **Affected Files** | `apps/showcase/pages/providers/cache/**`<br>`docs/features/providers/cache-providers.feature`<br>`tests/bdd/steps/providers.steps.ts` |
| **Target Milestone** | `v0.4.0-alpha` |

---

## 1. Problem Statement & BDD Verification Context

During `[DEBT-034]` removal of silent `if (await btn.isVisible().catch(() => false))` guards and ignored parameters in `tests/bdd/steps/providers.steps.ts`, all `/providers/cache/*` pages were confirmed to render static API documentation and code blocks without interactive storage-key outputs, fetch triggers, or a `"Hard Refresh (Bust Cache)"` button:

- `docs/features/providers/cache-providers.feature` Examples #1-#5 fail asserting actual storage target/key rendering and cache invalidation controls.

---

## 2. Acceptance Criteria

- [x] Add interactive live cache demo panels (displaying storage target, cache key, TTL state, Fetch, and Hard Refresh buttons) to `/providers/cache/*` showcase routes after Feature Freeze, or align `cache-providers.feature` specs with static documentation scope.
- [x] Verify `docs/features/providers/cache-providers.feature` passes 100% under strict `providers.steps.ts` assertions.

