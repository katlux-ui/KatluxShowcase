# [TASK-011-03] Present Vue 3 and Nuxt 3 setup and server-side capabilities equally across showcase docs

- **Status**: `[x] CLOSED`
- **Priority**: `P1 (High)`
- **Target Milestone**: `post-opensource`
- **Component / Package**: `apps/showcase` (`apps/showcase/pages/**`)
- **Type**: `Documentation`
- **Parent Task**: `TASK-011`
- **Related Tasks**: TASK-011-01, TASK-011-02
- **Assignee**: Unassigned
- **Created At**: 2026-12-30T18:37:41.420Z
- **Updated**: 2026-12-30
- **Closed At**: 2026-12-30T20:46:15.334Z

---

## 1. Objective

Showcase documentation currently assumes Nuxt (`nuxt.config.ts` and `app.config.ts`) across Getting Started, Presetting, Providers, and Blocks pages. Standalone Vue 3 developers need a dedicated Vue 3 + Vite Installation & Configuration guide and an explicit reference of all Nuxt vs. Standalone Vue 3 (CSR) differences.

---

## 2. Scope & Requirements

- Add a dedicated Vue 3 + Vite Installation & Configuration section/page (`vite.config.ts`, `main.ts`, `tsconfig.json`, optional `vue-router` and `vue-i18n` setup) alongside Nuxt installation.
- Document all Nuxt (SSR + Nitro) vs. Standalone Vue 3 (CSR-only) differences clearly (`useKatluxPreset()`, link resolution, i18n wiring, and server-only provider/cache exclusions).
- Update all affected Getting Started, Presetting, Providers, and Blocks showcase pages to provide both Nuxt and Vue 3 configuration examples where applicable.

---

## 3. Notes

Updated per product feedback to present Vue 3 and Nuxt 3 as equal first-class targets ("Katlux is for both Vue 3 and Nuxt 3; Nuxt adds optional server-side features") rather than a separate Vue 3 setup page:
- Removed separate apps/showcase/pages/home/vue-setup.vue and its sidebar item from apps/showcase/assets/data/navigation.json.
- Consolidated setup and compatibility into apps/showcase/pages/home/install.vue with equal top-level "Vue 3 (Vite)" and "Nuxt 3 (SSR)" tabs (Quick Start & Production Setup nested under Nuxt 3), a unified "Vue 3 & Nuxt 3 Compatibility" table (#compatibility), Package Entry Points matrix, and cross-framework useKatluxPreset() snippet.
- Updated docs/features/home/installation.feature to cover both Vue 3 (Vite) and Nuxt 3 (SSR) flows.
- Switched Home, Presetting, Creating a Preset, Blocks, and Providers pages to equal Vue 3 (Vite) / Nuxt 3 tabs, replaced "standalone Vue 3" wording across updated pages, and reframed server-side cache/provider/SSR/encryption notes as "Server-Side Feature (Nuxt / Node.js)".
- Replaced test with tests/pages/home/install-vue-nuxt.test.ts verifying equal tab order, full setup/compatibility coverage, zero stale /home/vue-setup links, zero "standalone Vue 3" phrasing, and zero internal task/bug/debt/RFC ID mentions.
- Note: MCP manifests and .agents/skills/** sync remain scoped to TASK-011-04.

---

## 4. Acceptance Criteria

- [x] Dedicated **Vue 3 + Vite Installation & Configuration** section/page is added alongside Nuxt setup covering `vite.config.ts` (`katlux()`), `main.ts` (`createKatlux()`), `tsconfig.json` generated types, and optional `vue-router` / `vue-i18n` integration.
- [x] Comprehensive **Nuxt vs. Standalone Vue 3 (CSR) Differences** reference explicitly documents every behavioral and architectural difference: `useKatluxPreset()` vs `useAppConfig()`, `RouterLink`/`<a>` vs `NuxtLink`, `vue-i18n` vs Nuxt i18n, and CSR-only boundaries (no Nitro server routes, `SSR: true` hydration, `CServerSessionCache`, `CNodeCryptoEncryptionProvider`, or server-written `HttpOnly` `CCookieCache`).
- [x] All affected Getting Started, Presetting, Providers, and Blocks showcase pages are audited and updated wherever configuration or usage previously assumed `nuxt.config.ts` or `app.config.ts` exclusively.
- [x] Showcase typecheck and documentation page tests pass with zero internal task ID mentions.
