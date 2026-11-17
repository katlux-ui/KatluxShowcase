# BUG-091: Data Providers Docs Missing Interactive Server Filter/Sort & Lazy-Loading Tree Demos

| Metadata | Details |
| :--- | :--- |
| **Status** | `[x] CLOSED` (Resolved `2026-11-14`) |
| **Priority** | `P2` (Showcase Parity / Documentation Gap) |
| **Package** | `apps/showcase` |
| **Subsystem** | `/providers/data/flat-api-server-side`, `/providers/data/tree-api-server-side` |
| **Affected Files** | `apps/showcase/pages/providers/data/flat-api-server-side.vue`<br>`apps/showcase/pages/providers/data/tree-api-server-side.vue`<br>`docs/features/providers/data-providers.feature`<br>`tests/bdd/steps/providers.steps.ts` |
| **Target Milestone** | `v0.4.0-alpha` |

---

## 1. Problem Statement & BDD Verification Context

During `[DEBT-034]` removal of silent `if (await ...isVisible().catch(() => false))` guards in `tests/bdd/steps/providers.steps.ts`, `/providers/data/flat-api-server-side` and `/providers/data/tree-api-server-side` were confirmed to be static API reference pages without interactive filter inputs, sortable column headers, or expandable tree nodes:

- `docs/features/providers/data-providers.feature` Scenarios `"Server-side query parameter generation"` and `"Tree node lazy loading"` fail strictly looking for filter/sort/expander DOM controls.

---

## 2. Acceptance Criteria

- [x] Add interactive server-side filter/sort datatable and lazy-loading tree demo widgets on `/providers/data/flat-api-server-side` and `/providers/data/tree-api-server-side` after Feature Freeze, or align `data-providers.feature` specs with static documentation scope.
- [x] Verify `docs/features/providers/data-providers.feature` passes 100% under strict `providers.steps.ts` assertions.

