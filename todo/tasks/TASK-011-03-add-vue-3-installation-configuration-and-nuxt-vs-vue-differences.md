# [TASK-011-03] Add Vue 3 installation, configuration, and Nuxt-vs-Vue differences across showcase docs

- **Status**: `[ ] TODO`
- **Priority**: `P1 (High)`
- **Target Milestone**: `post-opensource`
- **Component / Package**: `apps/showcase` (`apps/showcase/pages/**`)
- **Type**: `Documentation`
- **Parent Task**: `TASK-011`
- **Related Tasks**: TASK-011-01, TASK-011-02
- **Assignee**: Unassigned
- **Created At**: 2026-12-30T18:37:41.420Z

---

## 1. Objective

Showcase documentation currently assumes Nuxt (`nuxt.config.ts` and `app.config.ts`) across Getting Started, Presetting, Providers, and Blocks pages. Standalone Vue 3 developers need a dedicated Vue 3 + Vite Installation & Configuration guide and an explicit reference of all Nuxt vs. Standalone Vue 3 (CSR) differences.

---

## 2. Scope & Requirements

- Add a dedicated Vue 3 + Vite Installation & Configuration section/page (`vite.config.ts`, `main.ts`, `tsconfig.json`, optional `vue-router` and `vue-i18n` setup) alongside Nuxt installation.
- Document all Nuxt (SSR + Nitro) vs. Standalone Vue 3 (CSR-only) differences clearly (`useKatluxPreset()`, link resolution, i18n wiring, and server-only provider/cache exclusions).
- Update all affected Getting Started, Presetting, Providers, and Blocks showcase pages to provide both Nuxt and Vue 3 configuration examples where applicable.

---

## 3. Acceptance Criteria

- [ ] Dedicated **Vue 3 + Vite Installation & Configuration** section/page is added alongside Nuxt setup covering `vite.config.ts` (`katlux()`), `main.ts` (`createKatlux()`), `tsconfig.json` generated types, and optional `vue-router` / `vue-i18n` integration.
- [ ] Comprehensive **Nuxt vs. Standalone Vue 3 (CSR) Differences** reference explicitly documents every behavioral and architectural difference: `useKatluxPreset()` vs `useAppConfig()`, `RouterLink`/`<a>` vs `NuxtLink`, `vue-i18n` vs Nuxt i18n, and CSR-only boundaries (no Nitro server routes, `SSR: true` hydration, `CServerSessionCache`, `CNodeCryptoEncryptionProvider`, or server-written `HttpOnly` `CCookieCache`).
- [ ] All affected Getting Started, Presetting, Providers, and Blocks showcase pages are audited and updated wherever configuration or usage previously assumed `nuxt.config.ts` or `app.config.ts` exclusively.
- [ ] Showcase typecheck and documentation page tests pass with zero internal task ID mentions.
