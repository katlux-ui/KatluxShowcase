# [DEBT-065] Resolve preset contract cross-check warnings for v-model emits and KRadiobox model prop

- **Status**: `[x] CLOSED`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `post-opensource`
- **Component / Package**: `@katlux/toolkit` (`packages/katlux-toolkit/**`)
- **Type**: `Refactor`
- **Related Tasks**: None
- **Assignee**: Unassigned
- **Created At**: 2026-12-23T15:29:57.568Z
- **Updated**: 2026-12-30
- **Closed At**: 2026-12-30T23:08:28.908Z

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

## 3. Notes

Resolved all 14 preset contract [cross-check] warnings: updated addEmitMember in packages/katlux-mcp-helper/scripts/manifests/presetContractsManifest.mjs to expand TypeScript union-typed emit event names (fixing preset-contracts.manifest.json and packages/katlux-toolkit/bin/preset-contracts.json for KCheckbox, KCompositeInput, KContextMenu/KDropdown, KDataIterator, KDatatable, KGantt, KRangeSlider, KTooltip, and KTreeView), and removed the redundant undeclared model prop from templateProps in KRadiobox.global.vue (both default and modern presets use v-model/modelValue). Verified 0 [cross-check] warnings on npm run ai:build:packages, 0 errors across all 13 targets on npm run ai:check, and 541/541 files (4022/4022 tests) passing on npm run ai:test.

---

## 4. Acceptance Criteria

- [x] Audit each of the 14 reported preset contract cross-check mismatches across KCheckbox, KCompositeInput, KDatatable, KGantt, KRadiobox, KRangeSlider, and KTreeView
- [x] Update the affected preset contracts and/or cross-check logic so v-model @update:* listeners and KRadiobox templateProps "model" are declared accurately
- [x] Sync affected MCP preset contract manifests, showcase docs, and skills if any contract changes
- [x] Verify npm run ai:build:packages emits 0 [cross-check] warnings and npm run ai:check / npm run ai:test pass
