# [DEBT-047] Resolve Nuxt, Vite, and Vue SFC Production Build Warnings Across Toolkit, Providers, and Showcase

- **Status**: `[~] IN PROGRESS`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `v0.4.0-alpha`
- **Component / Package**: `@katlux/toolkit` (`packages/katlux-toolkit/**`), `@katlux/providers` (`packages/katlux-providers/**`), `@katlux/preset-modern` (`packages/katlux-preset-modern/**`), `@katlux/block-ecommerce` (`packages/katlux-block-ecommerce/**`), `apps/showcase/**`
- **Type**: `Refactor`
- **Related Tasks**: None
- **Assignee**: Unassigned
- **Updated**: 2026-11-19

---

## 1. Objective

Running a production Nuxt build (`npm run build:showcase`) emits several actionable Vue SFC, Nuxt module, Vite browser-externalization, and Rollup chunking warnings:

1. **Deprecated Vue SFC `:deep` Combinator Syntax (`@vue/compiler-sfc`)**:
   - Six warnings: `:deep usage as a combinator has been deprecated. Use :deep(<inner-selector>) instead of :deep <inner-selector>.`

2. **Duplicate Nuxt Component Registration (`MultiTabs`)**:
   - `WARN Overriding MultiTabs component. You can specify a priority option when calling addComponent to avoid this warning.`
   - Triggered in `packages/katlux-toolkit/src/module.ts`, where `addComponentsDir` scans `runtime/components` (discovering `KMultiTabs/MultiTabs.global.vue`) and a subsequent `addComponent({ name: 'MultiTabs', ... })` registers the same component again without `priority`.

3. **`node:crypto` Browser Externalization in `@katlux/providers`**:
   - `[plugin vite:resolve] Module "node:crypto" has been externalized for browser compatibility, imported by "packages/katlux-providers/dist/index.mjs"` followed by 9 Vite warnings for `__vite-browser-external` missing named exports (`createCipheriv`, `randomBytes`, `createDecipheriv`, `pbkdf2Sync`, `hkdfSync`, `createHash`, `pbkdf2`, `hkdf`).
   - Caused by `CNodeCryptoEncryptionProvider` (`packages/katlux-providers/services/EncryptionProvider/CNodeCryptoEncryptionProvider.ts` and `nodeCryptoHelpers.ts`) being statically re-exported through the browser-facing `@katlux/providers` root barrel.

4. **Mixed Dynamic + Static Imports (`[plugin vite:reporter]`)**:
   - `h3/dist/index.mjs` is dynamically imported by `packages/katlux-providers/dist/index.mjs` (`CCookieCache.ts` / `CServerSessionCache.ts`) while statically imported by Nuxt composables.
   - `KIcon.vue` / `KIcon.global.vue`, `KToast.vue` / `KToast.global.vue`, and `KToastContainer.vue` / `KToastContainer.global.vue` are simultaneously dynamically imported (via `usePresetComponent.js` and Nuxt async component wrappers) and statically imported (by `.global.vue` wrappers, `toastPlugin.client.ts`, preset templates, and showcase pages).

---

## 2. Scope & Requirements

- 1. **Fix Deprecated `:deep` Selectors**: Locate all `:deep <selector>` occurrences across `packages/**` and `apps/showcase/**` and migrate them to `:deep(<selector>)`.
- 2. **Fix `MultiTabs` Override Warning**: Audit `packages/katlux-toolkit/src/module.ts` and `packages/katlux-toolkit/src/runtime/components/KMultiTabs/MultiTabs.global.vue` to remove the duplicate `addComponent` registration or specify an explicit `priority`.
- 3. **Isolate `node:crypto` from Client Bundles (`@katlux/providers`)**: Separate or lazily load Node-only crypto bindings (`CNodeCryptoEncryptionProvider` / `nodeCryptoHelpers`) via a dedicated `@katlux/providers/node` entry point, conditional Vite/Nuxt build configuration, or environment-guarded dynamic import so client builds never bundle or externalize `node:crypto`.
- 4. **Resolve Mixed Dynamic/Static Import Chunk Warnings**: Audit `CCookieCache.ts` / `CServerSessionCache.ts` (`h3` import strategy) and `usePresetComponent.ts` / `KIcon.global.vue` / `KToast.global.vue` / `KToastContainer.global.vue` / `toastPlugin.client.ts` to unify static vs dynamic import paths (or mark Nuxt components consistently) without breaking preset switching or lazy loading.

---

## 3. Notes

Reported during `npm run build:showcase` (Nuxt v4 / Vite 7.2.2 / Nitro node-server preset). Note: non-actionable third-party data-age notices (`baseline-browser-mapping`, `caniuse-lite`) and `nuxt:google-fonts` font config can be evaluated separately if relevant.

---

## 4. Acceptance Criteria

- [ ] Replace all deprecated `:deep <inner-selector>` combinators with `:deep(<inner-selector>)` across SFCs so `@vue/compiler-sfc` emits zero `:deep` deprecation warnings during Nuxt build.
- [ ] Eliminate the `Overriding MultiTabs component` warning in `packages/katlux-toolkit/src/module.ts` (either remove the redundant `addComponent({ name: 'MultiTabs', ... })` call or pass an explicit `priority` option).
- [ ] Eliminate `[plugin vite:resolve] Module "node:crypto" has been externalized for browser compatibility` and all `__vite-browser-external` missing-export warnings (`createCipheriv`, `randomBytes`, `createDecipheriv`, `pbkdf2Sync`, `hkdfSync`, `createHash`, `pbkdf2`, `hkdf`) when building client bundles that import `@katlux/providers` (while preserving Node/SSR compatibility and existing `CNodeCryptoEncryptionProvider` API/tests).
- [ ] Resolve `[plugin vite:reporter]` mixed dynamic/static import chunking warnings for `h3` in `@katlux/providers` and `KIcon` / `KToast` / `KToastContainer` in `@katlux/toolkit` and `apps/showcase`.
- [ ] Run `npm run build` (`build:packages` + `build:showcase`), `npm run ai:test`, and `npm run ai:check` and confirm zero Vite/Rollup/Vue/Nuxt warnings across the build output (excluding external dependency notices like `baseline-browser-mapping` / `caniuse-lite`).
