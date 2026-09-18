# Changelog

All notable changes to the Katlux monorepo packages and showcase application will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

---

## [Unreleased]

### ⚠ Breaking API Changes
- **`@katlux/toolkit` Calendar Prop Standardization**:
  - Removed `calendarDefinedDays` and `calendarMarkedDays` props from `KDatePicker` and `KDateTimePicker` to unify prop naming with `KCalendar`.
  - Both components now exclusively use concise `definedDays` and `markedDays`.
  - **Migration**:
    - Replace `:calendarDefinedDays="..."` with `:definedDays="..."`
    - Replace `:calendarMarkedDays="..."` with `:markedDays="..."`

---

## [0.1.1-alpha.112] - 2026-09-15

### Fixed & Hardened
- **`@katlux/providers` CApplicationCache Eviction**: Implemented server-side watermark-based pruning (`MAX_ENTRIES = 10000`) for `CApplicationCache` via lazy TTL evaluation, preventing unbounded Node.js heap accumulation without requiring background timers.
- **`@katlux/providers` CSessionCache Eviction**: Removed `cleanupTimer` loops to ensure zero persistent background timers on stateful servers. Implemented watermark-based pruning (`MAX_SERVER_SESSIONS = 5000`) inside `set()`.
- **`@katlux/providers` CAPIFlatClientDataProvider Generics**: Added `<TRow = TDataRow>` generic parameter to `CAPIFlatClientDataProvider` to ensure full generic typing uniformity across all provider classes.
- **`@katlux/providers` & `@katlux/toolkit` Tree Type Safety**: Exported `TTreeRow<TRow>` and `ITreeDataProvider<TRow>` to formalize tree properties (`__treeNode`, `depth`, `isExpanded`, etc.) and ensure tree data providers adhere to standard interfaces.
- **`@katlux/toolkit` CSS Variable Isolation**: Refactored `KSlider`, `KRangeSlider`, `KTree`, and `KTreeCell` inline styles and percentage bindings to CSS custom properties (`--slider-fill`, `--range-start`, `--range-width`, `--tree-depth`), achieving strict compliance with Workspace Rules 4 & 5.
- **`@katlux/toolkit` Deep Relative Import Elimination**: Replaced fragile `../../../../components/...` deep relative imports across preset components with `#toolkit/components/...` to comply with Workspace Rule 6.
- **`@katlux/toolkit` Component Reliability**: Added native state guards to `KModal` (`!dialogRef.value.open`) before calling `showModal()` or `close()` to avoid browser `InvalidStateError` DOM exceptions.
- **`@katlux/block-ecommerce` Dead Code Cleanup**: Removed unused `gridStyles` and `listStyles` objects from `KProductList` and wired `useKatluxI18n()` for the empty text state.

### Performance & Architecture
- **`@katlux/providers` & `@katlux/toolkit` Pending Request Cancellation**: Added `cancelPending()` method to `ADataProvider` to cancel scheduled debounced filter/sort runs, and hooked `onScopeDispose` to automatically trigger cancellation.

---

## [0.1.1-alpha.111] - 2026-09-09

### Security & SSR Isolation (P0 Fixes)
- **`@katlux/providers` RequestProvider SSR Dedup Isolation**: In-flight request deduplication (`requestsInFlight`) is now strictly isolated to `event.context.__katluxRequestsInFlight` per HTTP request during SSR. The risk of responses mixing and data leaking between different users during concurrent requests on the server has been completely prevented.
- **`@katlux/providers` Application Cache Cookie Guard**: When a forwarded `Cookie` or `Authorization` header is detected in `RequestProvider` GET requests, reading and writing to the process-global `CApplicationCache` is automatically disabled. This prevents user-specific session data from causing Cache Poisoning in the global server cache.
- **`@katlux/providers` CSessionCache Session Isolation**: The `this.sessionId` memoization stored on the singleton instance on the server side has been removed. The session ID is now resolved via the isolated `event.context.sessionId` on every SSR request.
- **`@katlux/toolkit` Server Session Middleware**: Added a built-in Nitro server middleware that automatically isolates the `_session_id` cookie and `event.context.sessionId` for every SSR request across all Nuxt applications.

### Performance & Architecture
- **Large Dataset & Call Stack Protection**: Removed the `CompatRef` and `CompatArray` (`super.push(...items)`) layers, fixing the V8 `RangeError: Maximum call stack size exceeded` error occurring with 1,000,000 records. Fetching 1,000,000 records has been reduced to <50ms and O(1) pagination was provided (`large-dataset-perf.spec.ts`).
- **Breaking API Changes**:
  - Transitioned from `provider.pageData.value` to plain `provider.pageData` (`T[]`).
  - Transitioned from `provider.currentPage.value` to plain `provider.currentPage` (`number`).
  - Standardized the `useDataProvider(provider)` bridge composable and the observer pattern (`provider.subscribe()`) for Vue components and templates.
- **DataProvider Reactivity Guard**: Added automatic `this.notify()` triggering setters to the `loading`, `error`, and `rowCount` fields on `ADataProvider`; this architecturally mitigates the risk of silent UI update failures caused by forgotten notifications.

### Fixed & Hardened
- **`@katlux/block-charts` Boundary Protections**: Removed the reactive side effect (`setHovered(-1)`) from inside the `hoveredPoints` computed property in `KLineChart` and `KAreaChart` components; added `if (!item) return []` guards to prevent null and out-of-bounds errors when the dataset shrinks.
- **`@katlux/toolkit` Runtime Preset Safety**: Wrapped the `useCookie` call inside `PresetResolver.setActivePreset` with a `try/catch` and a `document.cookie` fallback for non-Nuxt context scenarios. Protected watcher calls in `PresetPlugin` with `nuxtApp.runWithContext`.
- **Package Dependencies & Type Validation**: Pinned the `"@katlux/providers": "*"` dependencies in `toolkit`, `block-charts`, and `block-ecommerce` packages to specific semver ranges. Added `env.d.ts` to `packages/katlux-toolkit`, achieving zero errors for package-level TypeScript compilation (`tsc`).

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
