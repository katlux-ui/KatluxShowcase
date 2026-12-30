# [TASK-011] Umbrella: Standalone Vue 3 + Vite Support Without Nuxt (CSR-Only, Nuxt-Parity DX)

- **Status**: `[ ] TODO`
- **Priority**: `P1 (High)`
- **Target Milestone**: `post-opensource`
- **Component / Package**: `@katlux/toolkit` (`packages/katlux-toolkit/**`)
- **Type**: `Architecture`
- **Related Tasks**: TASK-011-01, TASK-011-02, TASK-011-03, TASK-011-04
- **Assignee**: Unassigned
- **Updated**: 2026-12-30

---

## 1. Objective

Enable Katlux UI components, presets, blocks, and client/API data providers to run seamlessly in standalone Vue 3 + Vite applications (CSR-only SPAs, Laravel + Inertia, Rails + Vite, Tauri/Electron, micro-frontends) without requiring Nuxt 3, `#app` aliases, `#imports`, or Nitro server dependencies.

#### Core DX Mandate: Same Usage as Nuxt with Minimal Configuration
- **100% Identical `.vue` Authoring**: Day-to-day usage inside `.vue` files — auto-imported `K*` and block components, auto-imported provider classes/ciphers/enums and composables, global TypeScript types, CSS tokens & SCSS mixins, Pug or HTML templates, custom `presets/<name>/` overrides, and AI MCP workflows — **must remain identical to Nuxt with zero extra per-file boilerplate**.
- **Minimal 2-Step Configuration**:
  1. Vite config: add `katlux()` from the toolkit Vite entry alongside `vue()`.
  2. App entry: register `app.use(createKatlux({ katluxToolkit: { ... }, katluxProviders: { ... } }))` using the exact same configuration shape as Nuxt's app config.

#### Mandatory Documentation, MCP & Skill Files Requirement
- **DO NOT FORGET** to update **all** affected documentation pages, MCP servers/manifests, and AI skill files before closing this work.
- We **must** provide a dedicated **Vue 3 + Vite Installation & Configuration** section alongside Nuxt setup, and explicitly document **every difference** between Nuxt (SSR + Nitro) and Standalone Vue 3 (CSR-only) — including `useKatluxPreset()` vs `useAppConfig()`, `RouterLink`/`<a>` vs `NuxtLink`, `vue-i18n` vs Nuxt i18n, and CSR-only boundaries (no Nitro server routes, `SSR: true` hydration, server session cache, Node crypto provider, or server-written `HttpOnly` cookies).

---

## 2. Scope & Requirements

- **Umbrella Subtask 1 — Runtime Decoupling & Link Resolver**: Abstract static `#app` dependencies (`useState`, `useAppConfig`, `useNuxtApp`, `useRuntimeConfig`, `useCookie`, `useHead`) behind `useKatluxContext()` (`provide`/`inject` + fallback), migrate `useId` to native Vue 3.5, expose cross-framework `useKatluxPreset()`, and replace `<NuxtLink>` in button presets with `<KBaseLink>` (`NuxtLink` / `RouterLink` / `<a>`).
- **Umbrella Subtask 2 — `katlux()` Vite Plugin, `createKatlux()` Vue Plugin & Package Exports**: Share Vite build logic (component & provider auto-imports, global `.d.ts` generation, preset CSS & SCSS mixin injection, `#toolkit` / block aliases, local `presets/` auto-discovery, Pug/SCSS compilation config) and add standalone Vue/Vite subpath exports across toolkit, preset, and block packages without pulling required Nuxt runtime dependencies.
- **Umbrella Subtask 3 — Showcase Documentation (Vue Installation, Config & Differences)**: Add a dedicated Vue 3 + Vite Installation & Configuration section/page, document all Nuxt vs. Standalone Vue 3 (CSR) differences, and update Getting Started, Presetting, Providers, and Blocks showcase pages.
- **Umbrella Subtask 4 — MCP Manifests & AI Skill Files Sync**: Update MCP `init`/`config` queries, composable & preset-contract manifests, scaffolding/validation tools (rebuilding generated manifests), and update all affected AI skill files with Vue 3 installation, config, and Nuxt-vs-Vue differences.

---

## 3. Verification

- Feasibility RFC document in `docs/rfcs/` and minimal Vite + Vue 3 test fixture.

---

## 4. Subtasks

- [x] **TASK-011-01**: Decouple #app runtime via useKatluxContext and add KBaseLink in @katlux/toolkit (`[x] CLOSED`)
- [x] **TASK-011-02**: Implement katlux() Vite plugin, createKatlux() Vue plugin, and multi-entry packaging (`[x] CLOSED`)
- [x] **TASK-011-03**: Present Vue 3 and Nuxt 3 setup and server-side capabilities equally across showcase docs (`[x] CLOSED`)
- [x] **TASK-011-04**: Sync MCP manifests, scaffolding/validation tools, and AI skill files for Vue 3 support (`[x] CLOSED`)

---

## 5. Acceptance Criteria

- [ ] Audit all Nuxt-specific dependencies in `@katlux/toolkit`: `#app` imports (`useNuxtApp`, `useAppConfig`, `useRuntimeConfig`), template/preset resolvers, and auto-imported composables.
- [ ] Implement `useKatluxContext()` abstraction falling back to native Vue `provide()` / `inject()`.
- [ ] Implement dynamic link component resolver (`resolveLinkComponent()`) supporting `NuxtLink`, `RouterLink`, and native `<a>`.
- [ ] Prototype dual-entry packaging exporting both Nuxt module (`@katlux/toolkit/nuxt`) and pure Vue plugin (`@katlux/toolkit/vue` via `createKatlux()`).
- [ ] Evaluate template compilation: investigate compatibility of Pug templates in standard Vite + `@vitejs/plugin-vue` pipelines.
- [ ] Document technical strategy and necessary refactorings in a comprehensive RFC.
