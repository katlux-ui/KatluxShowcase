# [TASK-011-02] Implement katlux() Vite plugin, createKatlux() Vue plugin, and multi-entry packaging

- **Status**: `[ ] TODO`
- **Priority**: `P1 (High)`
- **Target Milestone**: `post-opensource`
- **Component / Package**: `@katlux/toolkit` (`packages/katlux-toolkit/**`)
- **Type**: `Feature`
- **Parent Task**: `TASK-011`
- **Related Tasks**: TASK-011-01
- **Assignee**: Unassigned
- **Created At**: 2026-12-30T18:37:41.172Z

---

## 1. Objective

Standalone Vue 3 + Vite developers need the exact same zero-boilerplate `.vue` DX as Nuxt (auto-imported components, providers, composables, global types, preset CSS/SCSS mixins, and local `presets/` discovery) with minimal setup (`katlux()` in `vite.config.ts` + `createKatlux()` in `main.ts`).

---

## 2. Scope & Requirements

- Extract shared Vite build wiring from `module.ts` into `katlux()` (`./vite`) covering component & provider auto-imports, global TypeScript declarations, CSS & SCSS mixin injection, `#toolkit` / block aliases, local `presets/` auto-discovery, Pug/SCSS compilation config, and opt-in `autoAiReference`.
- Implement `createKatlux()` (`./vue`) initializing `KatluxContext`, directives, toast support, and preset registration with the same config shape as Nuxt's app config.
- Update `package.json` subpath exports and optional peer dependencies across toolkit, official preset packages, and official block packages, and add standalone Vite + Vue 3 CSR integration tests.

---

## 3. Acceptance Criteria

- [ ] `katlux()` Vite plugin (`./vite`) and `createKatlux()` Vue plugin (`./vue`) deliver Nuxt-parity `.vue` authoring with minimal 2-file setup (`vite.config.ts` + `main.ts`), accepting the same `katluxToolkit` and `katluxProviders` configuration shape as Nuxt's app config.
- [ ] `katlux()` automatically wires component & provider/composable auto-imports, generated global TypeScript declarations, base/preset/local CSS & SCSS mixin injection, `#toolkit` and block aliases, local `presets/` auto-discovery, and Vite settings for Pug/SCSS `.vue` SFC compilation.
- [ ] Subpath exports (`"."` Nuxt module, `"./vue"`, `"./vite"`) work across toolkit, official preset packages, and official block packages without breaking existing Nuxt 3 modules or requiring Nuxt runtime dependencies in standalone Vue apps.
- [ ] Standalone Vite + Vue 3 (CSR) integration tests verify zero-import component rendering, stacked preset switching, `ADataProvider` binding, and custom local preset overrides without Nuxt installed.
