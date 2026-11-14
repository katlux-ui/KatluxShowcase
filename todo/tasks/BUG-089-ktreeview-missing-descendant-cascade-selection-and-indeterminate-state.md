# BUG-089: `KTreeView` Missing Descendant Cascade-Selection & Indeterminate Checkbox State

| Metadata | Details |
| :--- | :--- |
| **Status** | `[x] CLOSED` |
| **Priority** | `P2` (Component Feature Parity Defect) |
| **Package** | `@katlux/toolkit`, `@katlux/preset-modern`, `apps/showcase` |
| **Subsystem** | `KTreeView` / `/components/treeview` |
| **Affected Files** | `packages/katlux-toolkit/src/runtime/components/KTreeView/KTreeView.logic.ts`<br>`packages/katlux-toolkit/src/runtime/presets/default/components/KTreeView/KTreeView.vue`<br>`docs/features/components/hierarchical-data.feature`<br>`tests/bdd/steps/components.steps.ts` |
| **Target Milestone** | `v0.4.0-alpha` |

---

## 1. Problem Statement & BDD Verification Context

During `[DEBT-034]` removal of weak `>= 1` / silent checkbox assertions in `tests/bdd/steps/components.steps.ts`, `KTreeView.logic.ts` (`toggleRowSelection`) was observed to toggle only the clicked row rather than cascade-selecting descendant rows or tracking indeterminate parent state:

- Strictly asserting that checking `"Documents"` cascade-selects its descendants (`>= 2` checked checkboxes) in `docs/features/components/hierarchical-data.feature` fails with `Received: 1`.

---

## 2. Acceptance Criteria

- [x] Implement tree cascade selection and indeterminate parent checkbox state in `KTreeView` (`toggleRowSelection`) or document/configure `cascadeSelection` on `/components/treeview`.
- [x] Verify `docs/features/components/hierarchical-data.feature` passes 100% under strict `components.steps.ts` assertions.

