# DEBT-041: Toolkit Virtualization & Bulk Architecture: KTree Consolidation with `useVirtualDataset`, Non-Reactive Prop Access, and Dataset Bulk Operations Contract

| Metadata | Details |
| :--- | :--- |
| **Status** | `Open` |
| **Priority** | `P2` (Architecture Modernization & Technical Debt) |
| **Package** | `@katlux/toolkit`, `@katlux/providers` |
| **Subsystem** | Virtualization Composables & Bulk Operations (`KTree`, `useVirtualScroll`, `ADataProvider`, `KBulkActions`) |
| **Affected Files** | `packages/katlux-toolkit/src/runtime/presets/default/components/KTree/KTree.vue`<br>`packages/katlux-toolkit/src/runtime/composables/useVirtualScroll.ts`<br>`packages/katlux-toolkit/src/runtime/composables/useVirtualDataset.ts`<br>`packages/katlux-providers/services/DataProvider/ADataProvider.ts`<br>`packages/katlux-toolkit/src/runtime/presets/default/components/KBulkActions/KBulkActions.vue` |
| **Target Milestone** | `v0.3.0-alpha` |

---

## 1. Problem Statement & Audit Context

External audit identified architectural fragmentation and missing contracts across component virtualization, prop reactivity, and dataset bulk operations:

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

3. **Missing Dataset Bulk Operations Contract in Data Providers (`ADataProvider.ts`, `KBulkActions.vue`)**:
   - `KBulkActions` supports large-scale selections (`selectAll: true`, `unselectedRows: [...]`, `filter: {...}`).
   - However, `ADataProvider` lacks a standardized dataset bulk operations contract (`bulkUpdate`, `bulkDelete`, `bulkExecute`).
   - Consequently, components and showcase pages implement ad-hoc imperative loops or proprietary request structures to execute actions on selected items.
   - When 50,000 items are selected via `selectAll: true`, there is no standardized provider method to pass the selection specification (`{ selectAll, unselectedRows, filter }`) to the underlying server or client data layer for execution in a single atomic transaction.

---

## 2. Root Cause Analysis

- **Organic Evolutionary Growth**:
  - `KTree` was virtualized early in the toolkit lifecycle before `useVirtualDataset` was fully extracted and standardized.
- **Inconsistent Vue 3 Reactivity Primitives**:
  - Usage of `toValue()` (introduced in Vue 3.3) was inconsistently applied across earlier composables, leaving some configuration properties bound as static snapshot values.
- **Selection/Mutation Decoupling**:
  - Selection UI was built in `KBulkActions` without extending `ADataProvider`'s contract to handle set-based batch mutations.

---

## 3. Required Remediation

1. **Refactor `KTree` to Utilize `useVirtualDataset`**:
   - Integrate `KTree` with `useVirtualDataset` or adapt tree provider windowing into the shared virtual dataset interface.
   - Eliminate duplicated `_decryptedNodeMap` handling and range resolution in `KTree.vue`.
2. **Standardize Reactive Prop Access with `toValue()`**:
   - Audit `useVirtualScroll` and `KTree` to ensure all options (`buffer`, `containerHeight`, `itemHeight`, `scrollThreshold`) accept `MaybeRefOrGetter<T>` and are accessed via `toValue()`.
3. **Establish DataProvider Bulk Mutation Contract**:
   - Define `IBulkOperationPayload<TId = any>`:
     ```typescript
     export interface IBulkOperationPayload<TId = any> {
         selectAll: boolean
         selectedRows?: TId[]
         unselectedRows?: TId[]
         filter?: IDataFilter | null
     }
     ```
   - Add optional lifecycle hooks on `ADataProvider`:
     - `bulkDelete(selection: IBulkOperationPayload): Promise<IBulkOperationResult>`
     - `bulkUpdate(selection: IBulkOperationPayload, patch: Partial<TRow>): Promise<IBulkOperationResult>`
   - Wire `KBulkActions` to consume the standard provider contract when available.

---

## 4. Acceptance Criteria

- [ ] `KTree.vue` virtual logic is consolidated with `useVirtualDataset` standards.
- [ ] Changing `:buffer` or `:itemHeight` dynamically on `KTree` reactively updates virtual scroller calculations.
- [ ] `ADataProvider` defines standardized types and base methods for set-based bulk operations.
- [ ] `KBulkActions` cleanly forwards selection payloads to the provider contract.
- [ ] Unit and component tests in `packages/katlux-toolkit` and `packages/katlux-providers` pass cleanly.

