# [TASK-320] Refactor Block Packages to Support Preset Component Overrides via usePresetComponent

- **Status**: `[x] CLOSED`
- **Priority**: `P2 (Medium)`
- **Component / Package**: `@katlux/block-charts` (`packages/katlux-block-charts/**`), `@katlux/block-ecommerce` (`packages/katlux-block-ecommerce/**`)
- **Type**: `Refactor`
- **Assignee**: Unassigned
- **Created At**: 2027-01-01T21:55:59.481Z
- **Updated**: 2027-01-01
- **Closed At**: 2027-01-01T22:46:45.161Z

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

## 3. Notes

Implemented *.global.vue preset-aware wrappers using usePresetComponent() for all 6 @katlux/block-charts components (KAreaChart, KBarChart, KHeatMap, KLineChart, KPieChart, KScatterChart) and both @katlux/block-ecommerce components (KProductList, KProductListItem), keeping existing *.vue implementations as fallbacks. Added centralized chart prop/emit/expose types in packages/katlux-block-charts/types.ts, restricted Nuxt addComponentsDir to '**/*.global.vue', updated standalone vue.ts exports to reference *.global.vue wrappers, added #block-charts aliases in katlux-block-charts/src/module.ts, and updated scanComponentsDir in packages/katlux-toolkit/src/shared/presetDiscovery.ts to deterministically prefer *.global.vue over sibling *.vue files. Aligned block CSS custom properties with Katlux design tokens, added integration tests (ChartsPresetOverrides.spec.ts, EcommercePresetOverrides.spec.ts) and a scanComponentsDir test in vite.spec.ts, and synced showcase index pages, .agents/skills/katlux-presets/SKILL.md, and MCP manifests (build:manifests). Verification: both @katlux/block-charts and @katlux/block-ecommerce built cleanly; ESLint passed cleanly (0 errors, 0 warnings) on touched types/wrapper files; targeted suite (packages/katlux-block-charts, packages/katlux-block-ecommerce, packages/katlux-toolkit/tests/vite.spec.ts) passed 22/22 files, 167/167 tests. Pre-existing unrelated failures observed in repo-wide gates (not introduced by this task): npm run ai:check reported 4 TS errors only in apps/showcase/components/AppHeader.vue (lines 77, 81, 88, 180); full npm run ai:test had 5 pre-existing failures in packages/katlux-mcp-core/tests/binEntrypoints.spec.ts (2x missing startServer export in built @katlux/mcp-core), packages/katlux-mcp-helper/tests/queryAndValidatorEnhancements.spec.ts (--info-color vs --primary-500), packages/katlux-mcp-helper/tests/tools.query-and-batch.spec.ts (--primary-500 #8b5cf6 vs #2196f3), and 1 truncated mcp-helper test.

---

## 4. Acceptance Criteria

- [x] Refactor all 6 components in `packages/katlux-block-charts` (`KAreaChart`, `KBarChart`, `KHeatMap`, `KLineChart`, `KPieChart`, `KScatterChart`) to expose a `*.global.vue` wrapper delegating via `usePresetComponent('<ComponentName>', DefaultComponent)`.
- [x] Refactor both components in `packages/katlux-block-ecommerce` (`KProductList`, `KProductListItem`) to expose a `*.global.vue` wrapper delegating via `usePresetComponent('<ComponentName>', DefaultComponent)`.
- [x] Ensure preset registration (`registerPresetComponents`) can override block components without breaking existing props, emits, slots, or standalone Vue/Nuxt usage.
- [x] Ensure block CSS variables/tokens follow Katlux token conventions so presets can cleanly customize block appearance.
- [x] Add or update unit tests verifying default rendering and custom preset override resolution for block components.
- [x] Update affected documentation, MCP manifests (`build:manifests`), and skill files if public block/preset contracts change.
