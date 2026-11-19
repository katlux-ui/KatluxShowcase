# [BUG-111] KLayout Default scrollMode Still Locked to Container, Residual Function itemHeight Gaps & Missing KCombobox change Alias

- **Status**: `[ ] TODO`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `v0.4.0-alpha`
- **Component / Package**: `@katlux/toolkit` (`packages/katlux-toolkit/src/runtime/presets/default/components/{KLayout,KTree,KDataIterator}/**`, `packages/katlux-toolkit/src/runtime/components/{KLayout,KCombobox}/**`, `packages/katlux-toolkit/src/runtime/composables/useVirtualDataset.ts`)
- **Type**: `Bugfix`
- **Assignee**: Unassigned
- **Updated**: 2026-11-19

---

## 1. Objective

1. **`KLayout` default `scrollMode` was never changed from `'container'` to `'window'` (`KLayout.vue:19-28`)**:
   - When `scrollMode?: 'window' | 'container'` was added to `KLayout.vue`, its default remained `scrollMode: 'container'` (`height: 100dvh; max-height: 100dvh; overflow: hidden` with internal `.KLayout__main { overflow-y: auto }`), locking the viewport by default instead of defaulting to standard document scrolling (`scrollMode: 'window'`).
2. **Residual Function `itemHeight` Desynchronization in `useVirtualDataset`, `KTree`, and `KDataIterator`**:
   - `useVirtualDataset.ts:143-173` does not pass `getItem: (index) => deliveredIndexCache.value.get(index)` to `useVirtualScroll`, so when `itemHeight` is a function `(row, index) => number` on a server/random-access virtual provider, `useVirtualScroll`'s `rowOffsets` prefix-sum passes `undefined` as `item` for indices `>= pageSize` even after those rows are cached in `deliveredIndexCache`.
   - `useVirtualDataset.ts:584-621` (`ensureVisible` and `handleKeyDown`) calculates `rowTop = index * itemH` with a fixed scalar height instead of dynamic row offsets when `itemHeight` is a function.
   - `KTree.vue` and `KDataIterator.vue` accept `itemHeight` as a function `(row, index) => number`, but unlike `KDatatable.vue`, they do not apply per-item height styling (`getRowStyle`) to rendered virtual items.
3. **Missing Legacy `change` Event Alias on `KCombobox` (`KCombobox.logic.ts:267-278`)**:
   - Commit `58d169e` removed `change` from `KCombobox`, and while `BUG-075` restored legacy event aliases on `KDataIterator`, `KDatePicker`, `KTreePicker`, and `KGantt`, `KCombobox.logic.ts:271, 276` still calls `emit('update:modelValue', value)` without `emitWithLegacy('update:modelValue', ['change'], value)`.

---

## 2. Scope & Requirements

- Change `KLayout` default `scrollMode` to `'window'`, declare `scrollMode` on `KLayout.global.vue`, and document it in `KLayout.md`.
- Wire `getItem` and dynamic-offset keyboard navigation in `useVirtualDataset.ts`, and bind per-item height styles in `KTree.vue` and `KDataIterator.vue` when `itemHeight` is a function.
- Emit legacy `change` alias via `emitWithLegacy('update:modelValue', ['change'], ...)` in `KCombobox.logic.ts`.

---

## 3. Acceptance Criteria

- [ ] Change the default scrollMode in packages/katlux-toolkit/src/runtime/presets/default/components/KLayout/KLayout.vue from 'container' to 'window' so KLayout uses normal document/window scrolling by default (with scrollMode="container" as an explicit opt-in), forward scrollMode in KLayout.global.vue, and document scrollMode in .agents/skills/katlux-components/components/KLayout.md.
- [ ] In useVirtualDataset.ts (L143-173 and L584-621), pass getItem: (index) => deliveredIndexCache.value.get(index) to useVirtualScroll so dynamic function itemHeight(row, index) receives cached random-access rows for index >= datasetItems.length, and use dynamic row offsets in ensureVisible / handleKeyDown when itemHeight is a function.
- [ ] In KTree.vue (packages/katlux-toolkit/src/runtime/presets/default/components/KTree/KTree.vue) and KDataIterator.vue (packages/katlux-toolkit/src/runtime/presets/default/components/KDataIterator/KDataIterator.vue), apply per-row/item height styling when props.itemHeight is a function (row, index) => number so rendered DOM item heights stay synchronized with virtual spacer offsets.
- [ ] In KCombobox.logic.ts (L40-47, L267-278), restore the legacy change event alias via emitWithLegacy('update:modelValue', ['change'], value) when an option is selected, matching KDatePicker and KTreePicker backward compatibility after commit 58d169e.
- [ ] Add unit tests covering KLayout default scrollMode="window" vs scrollMode="container", function itemHeight with deliveredIndexCache random-access rows and KTree/KDataIterator row styles, and KCombobox legacy @change event emission.
