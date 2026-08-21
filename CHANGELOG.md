# Changelog

All notable changes to the Katlux monorepo packages and showcase application will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

---

## [0.1.1-alpha.94] - 2026-08-20

### Fixed
- **`@katlux/toolkit`**: Auto-install `@nuxtjs/i18n` transparently via Nuxt Kit's `installModule` when the consumer has not already added it. This resolves the `$setup.t is not a function` runtime regression introduced in alpha.88+ where Katlux preset components began relying on `nuxtApp.$t` (provided by `@nuxtjs/i18n`) for translations. Consumers no longer need to manually add `@nuxtjs/i18n` to their project. Projects that already have `@nuxtjs/i18n` configured are unaffected — the toolkit checks `hasNuxtModule('@nuxtjs/i18n')` first and skips installation.

---

## [0.1.1-alpha] - 2026-08-19

### Added
- **Global Internationalization (i18n) & Translation Hardening**: Standardized all user-facing UI text, `aria-label`s, button actions, empty states, and JavaScript logic strings (`KBulkActions`, `KDatatable`, `KAlert`, `KTabs`, `KPagination`, `KTree`, `KModal`, `KTextbox`) to use dynamic `t()` lookups without static fallbacks.
- **WAI-ARIA Accessibility Hardening**: Enhanced component landmarks, ARIA roles (`role="dialog"`, `role="grid"`, `role="region"`, `role="tablist"`), keyboard traps, and keyboard navigation (`Enter`, `Space`, `Escape`).
- **Accessible Form Input Clips**: Refactored checkbox and radio inputs to use accessible clip positioning (`clip: rect(...)`) instead of `display: none` to preserve screen reader accessibility.
- **Component Development Rules**: Updated workspace rules in `.agents/rules/rules.md` and `.agents/skills/KATLUX_AI_REFERENCE.md` enforcing mandatory unit tests, WAI-ARIA standards, translation-first labels without prop bloat, and CSS variable styling across all components, presets, and blocks.
- **KAlert Component**: Added full implementation supporting 4 visual types (`info`, `success`, `warning`, `danger`), optional `title` header, dismissible state with fade animation, and `@dismiss` event.
- **KCalendar Week View**: Implemented `KCalendarWeek` component supporting week-grid layout, current date highlighting, and day selection. Added multi-month view (`:viewCount="3"`) and week view examples to the documentation.
- **E-Commerce Blocks Navigation**: Added E-Commerce Overview route (`/blocks/ecommerce`) to sidebar navigation for easy accessibility.
- **White-Labeling & Data Provider Docs**: Added detailed explanations of HSL CSS design tokens, dynamic preset theme/template swapping, multi-tenant SaaS integration strategies, and the 6 built-in data caching strategies to the Showcase homepage (`index.vue`).

### Changed
- **Showcase Code Blocks**: Standardized all `<pre>` tags inside `CodeBlock` components with `v-pre` directives to prevent Vue template compiler slot parsing errors.
- **Mobile Responsiveness**: Improved responsive grid layouts, card widths, and code block overflow handling across all showcase pages.

### Removed
- **Unused Search Tree Components**: Removed stubbed `KSearchTree` and `KSearchTreeDropdown` components; search functionality will be integrated directly via DataProvider filter parameters in a future release.
