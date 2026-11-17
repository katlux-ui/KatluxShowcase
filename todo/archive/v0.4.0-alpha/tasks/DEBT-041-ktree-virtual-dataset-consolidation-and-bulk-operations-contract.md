# DEBT-041: Toolkit Virtualization Architecture: KTree Consolidation with `useVirtualDataset` and Reactive Prop Access

| Metadata | Details |
| :--- | :--- |
| **Status** | `[x] CLOSED` |
| **Priority** | `P2` (Architecture Modernization & Technical Debt) |
| **Package** | `@katlux/toolkit`, `@katlux/providers` |
| **Subsystem** | Virtualization Composables (`KTree`, `useVirtualScroll`, `useVirtualDataset`) |
| **Affected Files** | `packages/katlux-toolkit/src/runtime/presets/default/components/KTree/KTree.vue`<br>`packages/katlux-toolkit/src/runtime/components/KTree/KTree.logic.ts`<br>`packages/katlux-toolkit/src/runtime/composables/useVirtualScroll.ts`<br>`packages/katlux-toolkit/src/runtime/composables/useVirtualDataset.ts`<br>`packages/katlux-providers/services/DataProvider/CTreeClientDataProvider.ts` |
| **Target Milestone** | `v0.3.0-alpha` |

---

## 1. Problem Statement & Audit Context

External audit identified architectural fragmentation across component virtualization and prop reactivity:

1. **`KTree` Virtual Logic Fragmented from `useVirtualDataset` (`KTree.vue:176-250`)**:
   - While `KDatatable` and other virtualized components leverage the unified `useVirtualDataset` composable, `KTree` implements virtual scrolling ad-hoc directly on top of `useVirtualScroll`.
   - `KTree` manually binds `dp.resolveRangeRows`, manually checks `dp._decryptedNodeMap`, and maintains independent window state.
   - Because it bypasses `useVirtualDataset`, `KTree` cannot benefit from centralized sparse page buffer management, optimistic mutation synchronization, unified selection state (`selectAll`, `unselectedRows`), or background error retry mechanisms.

2. **Non-Reactive Prop Unwrapping in Virtualization Composables (`KTree.vue:206`, `useVirtualScroll.ts:21`)**:
   - In `KTree.vue`:
     ```typescript
     buffer: props.buffer ?? 5
     ```
     `props.buffer` is evaluated once as a raw primitive at component creation. If the parent component dynamically binds or updates `:buffer`, the change is completely ignored by `useVirtualScroll`.
   - Similar non-reactive reads exist for `scrollThreshold` and other configuration options in `useVirtualScroll.ts` where options are unwrapped without `toValue()` or computed reactive wrappers.

---

## 2. Root Cause Analysis

- **Organic Evolutionary Growth**:
  - `KTree` was virtualized early in the toolkit lifecycle before `useVirtualDataset` was fully extracted and standardized.
- **Inconsistent Vue 3 Reactivity Primitives**:
  - Usage of `toValue()` (introduced in Vue 3.3) was inconsistently applied across earlier composables, leaving some configuration properties bound as static snapshot values.

---

## 3. Required Remediation

1. **Refactor `KTree` to Utilize `useVirtualDataset`**:
   - Integrate `KTree` with `useVirtualDataset` or adapt tree provider windowing into the shared virtual dataset interface.
   - Eliminate duplicated `_decryptedNodeMap` handling and range resolution in `KTree.vue`.
2. **Standardize Reactive Prop Access with `toValue()`**:
   - Audit `useVirtualScroll`, `useVirtualDataset`, and `KTree` to ensure options (`buffer`, `containerHeight`, `viewportHeight`, `itemHeight`, `scrollThreshold`, `columns`, `virtualScroll`, `idKey`) accept `MaybeRefOrGetter<T>` and are accessed reactively via `toValue()` (guarding function callbacks like `itemHeight(item, index)`).

---

## 4. Acceptance Criteria

- [x] `KTree.vue` virtual logic is consolidated with `useVirtualDataset` standards.
- [x] Changing `:buffer` or `:itemHeight` dynamically on `KTree` reactively updates virtual scroller calculations.
- [x] Unit and component tests in `packages/katlux-toolkit` and `packages/katlux-providers` pass cleanly.

