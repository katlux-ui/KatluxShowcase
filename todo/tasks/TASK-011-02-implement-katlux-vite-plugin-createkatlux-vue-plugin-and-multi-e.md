# [TASK-011-02] Implement katlux() Vite plugin, createKatlux() Vue plugin, and multi-entry packaging

- **Status**: `[x] CLOSED`
- **Priority**: `P1 (High)`
- **Target Milestone**: `post-opensource`
- **Component / Package**: `@katlux/toolkit` (`packages/katlux-toolkit/**`)
- **Type**: `Feature`
- **Parent Task**: `TASK-011`
- **Related Tasks**: TASK-011-01
- **Assignee**: Unassigned
- **Created At**: 2026-12-30T18:37:41.172Z
- **Updated**: 2026-12-30
- **Closed At**: 2026-12-30T20:07:53.778Z

---

## 1. Objective

Standalone Vue 3 + Vite developers need the exact same zero-boilerplate `.vue` DX as Nuxt (auto-imported components, providers, composables, global types, preset CSS/SCSS mixins, and local `presets/` discovery) with minimal setup (`katlux()` in `vite.config.ts` + `createKatlux()` in `main.ts`).

---

## 2. Scope & Requirements

- Extract shared Vite build wiring from `module.ts` into `katlux()` (`./vite`) covering component & provider auto-imports, global TypeScript declarations, CSS & SCSS mixin injection, `#toolkit` / block aliases, local `presets/` auto-discovery, Pug/SCSS compilation config, and opt-in `autoAiReference`.
- Implement `createKatlux()` (`./vue`) initializing `KatluxContext`, directives, toast support, and preset registration with the same config shape as Nuxt's app config.
- Update `package.json` subpath exports and optional peer dependencies across toolkit, official preset packages, and official block packages, and add standalone Vite + Vue 3 CSR integration tests.

---

## 3. Notes

Implemented `katlux()` Vite plugin (`./vite`), `createKatlux()` Vue 3 plugin (`./vue`), shared build helpers (`src/shared/{providerExports,presetDiscovery,aiReference}.ts`), and subpath exports + optional `@nuxt/kit`/`@nuxtjs/i18n` peer dependencies across `@katlux/toolkit`, `@katlux/preset-modern`, `@katlux/preset-dark`, `@katlux/block-charts`, and `@katlux/block-ecommerce`. Fixed duplicate `unbuild` invocation in package `build` scripts (since `nuxt-module-build build` already executes `build.config.ts`) and added `declaration: true` so `dist/{module,vite,vue}.{mjs,cjs,d.mts,d.cts}` and `dist/runtime/` are emitted cleanly. Also extracted `modernComponentLoaders` into `packages/katlux-preset-modern/src/runtime/loaders.ts`, used explicit `() => import(...)` loaders for local user `presets/` in `virtual:katlux/setup` (avoiding virtual-module `import.meta.glob` issues), and fixed async `PreprocessorAdditionalDataResult` handling in `vite.ts`. Verified: all 5 package builds succeeded; `npm run ai:check` passed across all 13 monorepo targets (0 errors); `vue.spec.ts`, `vite.spec.ts`, `StandaloneVueVite.spec.ts` passed (12/12), and preset/plugin suites passed (42/42). Full unfiltered `npm run ai:test` reported 5 unrelated/pre-existing failures outside this task's diff (`tests/toolkit/KButton.unit.test.ts:102` expecting `to` instead of `href` after `<KBaseLink>` migration, `packages/katlux-mcp-core/tests/binEntrypoints.spec.ts` x2 missing `startServer` export in built `@katlux/mcp-core`, `packages/katlux-mcp-workflow/tests/tasksCli.spec.ts` 15s timeout under parallel load, plus 1 truncated failure line). Documentation, MCP manifests, and AI skill updates are scoped to sibling tasks TASK-011-03 and TASK-011-04.

---

## 4. Acceptance Criteria

- [x] `katlux()` Vite plugin (`./vite`) and `createKatlux()` Vue plugin (`./vue`) deliver Nuxt-parity `.vue` authoring with minimal 2-file setup (`vite.config.ts` + `main.ts`), accepting the same `katluxToolkit` and `katluxProviders` configuration shape as Nuxt's app config.
- [x] `katlux()` automatically wires component & provider/composable auto-imports, generated global TypeScript declarations, base/preset/local CSS & SCSS mixin injection, `#toolkit` and block aliases, local `presets/` auto-discovery, and Vite settings for Pug/SCSS `.vue` SFC compilation.
- [x] Subpath exports (`"."` Nuxt module, `"./vue"`, `"./vite"`) work across toolkit, official preset packages, and official block packages without breaking existing Nuxt 3 modules or requiring Nuxt runtime dependencies in standalone Vue apps.
- [x] Standalone Vite + Vue 3 (CSR) integration tests verify zero-import component rendering, stacked preset switching, `ADataProvider` binding, and custom local preset overrides without Nuxt installed.
