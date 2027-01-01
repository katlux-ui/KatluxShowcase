# [TASK-320] Refactor Block Packages to Support Preset Component Overrides via usePresetComponent

- **Status**: `[ ] TODO`
- **Priority**: `P2 (Medium)`
- **Component / Package**: `@katlux/block-charts` (`packages/katlux-block-charts/**`), `@katlux/block-ecommerce` (`packages/katlux-block-ecommerce/**`)
- **Type**: `Refactor`
- **Assignee**: Unassigned
- **Created At**: 2027-01-01T21:55:59.481Z

---

## 1. Objective

Neither `packages/katlux-block-charts` nor `packages/katlux-block-ecommerce` currently uses `usePresetComponent()` or `*.global.vue` preset wrapper components. As a result, Katlux presets can only style block components via CSS custom properties and cannot override their component templates via `registerPresetComponents()`.

---

## 2. Scope & Requirements

- Add `*.global.vue` wrapper components using `usePresetComponent()` for all 6 chart components in `packages/katlux-block-charts`: `KAreaChart`, `KBarChart`, `KHeatMap`, `KLineChart`, `KPieChart`, `KScatterChart`.
- Add `*.global.vue` wrapper components using `usePresetComponent()` for both ecommerce components in `packages/katlux-block-ecommerce`: `KProductList`, `KProductListItem`.
- Keep existing default implementations as the fallback components passed to `usePresetComponent()`.
- Verify Nuxt module registration and standalone Vue exports continue to resolve cleanly.
- Verify preset CSS variable/token support across block components and add unit tests for preset override resolution.

---

## 3. Acceptance Criteria

- [ ] Refactor all 6 components in `packages/katlux-block-charts` (`KAreaChart`, `KBarChart`, `KHeatMap`, `KLineChart`, `KPieChart`, `KScatterChart`) to expose a `*.global.vue` wrapper delegating via `usePresetComponent('<ComponentName>', DefaultComponent)`.
- [ ] Refactor both components in `packages/katlux-block-ecommerce` (`KProductList`, `KProductListItem`) to expose a `*.global.vue` wrapper delegating via `usePresetComponent('<ComponentName>', DefaultComponent)`.
- [ ] Ensure preset registration (`registerPresetComponents`) can override block components without breaking existing props, emits, slots, or standalone Vue/Nuxt usage.
- [ ] Ensure block CSS variables/tokens follow Katlux token conventions so presets can cleanly customize block appearance.
- [ ] Add or update unit tests verifying default rendering and custom preset override resolution for block components.
- [ ] Update affected documentation, MCP manifests (`build:manifests`), and skill files if public block/preset contracts change.
