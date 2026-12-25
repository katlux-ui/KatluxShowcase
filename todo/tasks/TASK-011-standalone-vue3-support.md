# [TASK-011] Investigation: Standalone Vue 3 Support Without Nuxt (CSR-Only, No SSR)

- **Status**: `[ ] TODO`
- **Priority**: `P1 (High)`
- **Target Milestone**: `post-opensource`
- **Component / Package**: `@katlux/toolkit`, `@katlux/presets`, `@katlux/block-*`
- **Assignee**: Unassigned
- **Updated**: 2026-12-22

---

## 1. Objective

Investigate and document the architectural requirements for enabling Katlux UI components to function in standalone Vue 3 applications (e.g. Vite SPA, CSR-only) without requiring Nuxt 3, `#app` aliases, `#imports`, or Nitro server dependencies.

#### Key Architectural Requirements
- **Abstract Nuxt Dependencies (`#app`)**:
  Replace direct imports of `useAppConfig()` and `useState()` with an internal `useKatluxContext()` that falls back to Vue's native `provide()` / `inject()`.
- **Link Resolver**:
  Replace `<NuxtLink>` in default components with a dynamic resolver:
  ```vue
  <component :is="resolveLinkComponent()" :to="href">
  ```
  This allows Katlux to render `NuxtLink` in Nuxt, `RouterLink` in Vue Router SPAs, or standard `<a>` tags in standalone contexts.
- **Dual Entry Packaging**:
  Export `@katlux/toolkit` as both a Nuxt module (`@katlux/toolkit/nuxt`) and a pure Vue 3 plugin (`@katlux/toolkit/vue` via `app.use(createKatlux())`).

---

## 2. Scope & Requirements

_Implementation scope pending definition._

---

## 3. Verification

- Feasibility RFC document in `docs/rfcs/` and minimal Vite + Vue 3 test fixture.

---

## 4. Acceptance Criteria

- [ ] Audit all Nuxt-specific dependencies in `@katlux/toolkit`: `#app` imports (`useNuxtApp`, `useAppConfig`, `useRuntimeConfig`), template/preset resolvers, and auto-imported composables.
- [ ] Implement `useKatluxContext()` abstraction falling back to native Vue `provide()` / `inject()`.
- [ ] Implement dynamic link component resolver (`resolveLinkComponent()`) supporting `NuxtLink`, `RouterLink`, and native `<a>`.
- [ ] Prototype dual-entry packaging exporting both Nuxt module (`@katlux/toolkit/nuxt`) and pure Vue plugin (`@katlux/toolkit/vue` via `createKatlux()`).
- [ ] Evaluate template compilation: investigate compatibility of Pug templates in standard Vite + `@vitejs/plugin-vue` pipelines.
- [ ] Document technical strategy and necessary refactorings in a comprehensive RFC.
