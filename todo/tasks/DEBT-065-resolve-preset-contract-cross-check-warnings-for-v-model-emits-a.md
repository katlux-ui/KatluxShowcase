# [DEBT-065] Resolve preset contract cross-check warnings for v-model emits and KRadiobox model prop

- **Status**: `[ ] TODO`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `post-opensource`
- **Component / Package**: `@katlux/toolkit` (`packages/katlux-toolkit/**`)
- **Type**: `Refactor`
- **Related Tasks**: None
- **Assignee**: Unassigned
- **Created At**: 2026-12-23T15:29:57.568Z

---

## 1. Objective

`npm run ai:build:packages` emits 14 `[cross-check]` warnings indicating mismatches between `*.global.vue` bindings/listeners and declared preset contracts:
- `KCheckbox`: `@update:model`
- `KCompositeInput`: `@update:selectionValue`, `@update:inputValue`
- `KDatatable`: `@update:selectedRows`, `@update:unselectedRows`, `@update:currentPage`, `@update:pageSize`
- `KGantt`: `@update:selectedRows`, `@update:unselectedRows`
- `KRadiobox`: `templateProps` passes `"model"`
- `KRangeSlider`: `@update:minValue`, `@update:maxValue`
- `KTreeView`: `@update:selectedRows`, `@update:unselectedRows`

These warnings do not break runtime behavior, but custom preset authors and MCP `preset:*` lookups rely on accurate preset contracts.

---

## 2. Scope & Requirements

- packages/katlux-toolkit/**
- packages/katlux-mcp-helper/scripts/manifests/presetContractsManifest.mjs (if contracts change)

---

## 3. Acceptance Criteria

- [ ] Audit each of the 14 reported preset contract cross-check mismatches across KCheckbox, KCompositeInput, KDatatable, KGantt, KRadiobox, KRangeSlider, and KTreeView
- [ ] Update the affected preset contracts and/or cross-check logic so v-model @update:* listeners and KRadiobox templateProps "model" are declared accurately
- [ ] Sync affected MCP preset contract manifests, showcase docs, and skills if any contract changes
- [ ] Verify npm run ai:build:packages emits 0 [cross-check] warnings and npm run ai:check / npm run ai:test pass
