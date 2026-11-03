# [DEBT-023] Toolkit `sideEffects` Whitelist, `MultiTabs` Component Alias & Lingering Component Parity Fixes

- **Status**: `[x] CLOSED`
- **Priority**: `P2 (Medium / Bundling & Component Parity)`
- **Target Milestone**: `v0.3.0-alpha`
- **Component / Package**: `@katlux/toolkit`, `@katlux/preset-modern`
- **Related Files**: `packages/katlux-toolkit/package.json`, `packages/katlux-toolkit/src/runtime/presets/default/components/KMultiTabs/KMultiTabs.logic.ts:17-19`, `tests/treeshaking.spec.ts:41-44`, `KDataIterator.vue`, `preset-modern/components/KCheckbox/`
- **Assignee**: Unassigned

---

## Description

1. **`sideEffects` Whitelist Omits `**/*.vue`**:
   - `packages/katlux-toolkit/package.json` specifies a `sideEffects` whitelist that omits `**/*.vue`.
   - While Nuxt modules handle SFC styles via runtime injection, consumers importing components directly in Vite/Webpack bare-import builds may have `<style>` blocks dropped during tree-shaking because SFC modules are treated as pure.
   - The current test in `tests/treeshaking.spec.ts:41-44` only verifies the package.json string and bundle report HTML existence, without verifying style retention.

2. **`MultiTabs -> KMultiTabs` Missing Component Alias**:
   - Renaming `MultiTabs` to `KMultiTabs` provided TypeScript type aliases, but because components are auto-imported by filename, `<MultiTabs>` in templates no longer resolves without a registered component alias. No deprecation warning or changelog entry was provided.

3. **Component Parity & Hydration Items**:
   - `KDataIterator`: CSS hardcodes `gap: 10px` and ignores global layout gap tokens.
   - Modern `KCheckbox`: Does not emit `blur` events, breaking `onBlur` form validation in `preset-modern`.
   - `KLayout`: Defaults to `container` layout instead of opt-in `window`.
   - `KBulkActions`: Predicate function executes with incorrect argument types; errors thrown inside predicates are swallowed silently in a generic `catch`.
   - `KGantt`: `baseNow` set in setup causes SSR hydration divergence between server and client. Fixed header offset uses prop height instead of DOM-measured height.
   - Showcase Chart Demos: Direct calls to `Math.random()` in component `setup()` create SSR hydration mismatches that are currently masked by wrapping in `<ClientOnly>`.

---

## Acceptance Criteria

1. **Update `sideEffects` in `package.json`**:
   - Include `**/*.vue` and `**/*.css` in `packages/katlux-toolkit/package.json` `sideEffects`.
2. **Component Template Alias for `<MultiTabs>`**:
   - Register a component alias mapping `<MultiTabs>` to `<KMultiTabs>` with a deprecation notice.
3. **Resolve Component Gaps**:
   - Support global gap tokens in `KDataIterator`.
   - Emit `blur` events in modern `KCheckbox`.
   - Fix `KBulkActions` predicate argument types and error handling.
   - Replace setup-level `Math.random()` in chart demos with deterministic seeded values.
