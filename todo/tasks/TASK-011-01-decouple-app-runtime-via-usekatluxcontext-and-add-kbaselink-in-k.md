# [TASK-011-01] Decouple #app runtime via useKatluxContext and add KBaseLink in @katlux/toolkit

- **Status**: `[ ] TODO`
- **Priority**: `P1 (High)`
- **Target Milestone**: `post-opensource`
- **Component / Package**: `@katlux/toolkit`, `@katlux/preset-modern`
- **Type**: `Refactor`
- **Parent Task**: `TASK-011`
- **Related Tasks**: None
- **Assignee**: Unassigned
- **Created At**: 2026-12-30T18:37:40.931Z

---

## 1. Objective

Shared runtime files in `@katlux/toolkit` (`KModal.global.vue`, `KDatatable.global.vue`, `usePresetComponent.ts`, `useKatluxI18n.ts`, `PresetResolver.ts`) statically import `#app`, and `KButton.vue` hardcodes `<NuxtLink>`, causing non-Nuxt Vite builds to fail module resolution.

---

## 2. Scope & Requirements

- Remove static `#app` imports from shared runtime files, migrating `useId` to native Vue 3.5 and routing preset/config/i18n/DOM-head access through `useKatluxContext()` (`provide`/`inject` + fallback).
- Expose a unified `useKatluxPreset()` composable (`{ activePreset, presetList, setPreset }`) working identically in Nuxt (synced with app config & SSR state) and standalone Vue 3 CSR.
- Implement `<KBaseLink>` / `resolveLinkComponent()` for `KButton.vue` (`default` and `@katlux/preset-modern`) handling `:to` (`NuxtLink` / `RouterLink` for internal routes) vs `:href` (native `<a>` for external URLs or router-less apps).

---

## 3. Acceptance Criteria

- [ ] Zero static `#app` or `#imports` imports remain in shared runtime components, composables, directives, or utilities in `@katlux/toolkit` (`useId` in `KModal.global.vue` migrated to native `vue`).
- [ ] `useKatluxContext()` (`provide`/`inject` + fallback) and cross-framework `useKatluxPreset()` (`{ activePreset, presetList, setPreset }`) manage preset state, config, `vue-i18n`/built-in 24-locale translations, and `<html data-preset="...">` synchronization across both Nuxt and standalone Vue 3.
- [ ] `<KBaseLink>` / `resolveLinkComponent()` replaces hardcoded `<NuxtLink>` in `KButton.vue` (`default` and `@katlux/preset-modern`), binding `:to` for `NuxtLink` / `RouterLink` (internal routes) and `:href` for native `<a>` (external URLs or router-less Vue apps).
- [ ] Unit tests verify `useKatluxContext()`, `useKatluxPreset()`, and `<KBaseLink>` resolution in both Nuxt-bridged and pure Vue 3 CSR contexts.
