# Changelog

All notable changes to the Katlux monorepo packages and showcase application will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

---

## [0.1.1-alpha.111] - 2026-09-09

### Security & SSR Isolation (P0 Fixes)
- **`@katlux/providers` RequestProvider SSR Dedup Isolation**: In-flight request deduplication (`requestsInFlight`) is now strictly isolated to `event.context.__katluxRequestsInFlight` per HTTP request during SSR. Sunucu tarafındaki eşzamanlı isteklerde farklı kullanıcılara ait yanıtların birbirine karışması ve veri sızıntısı riski tamamen önlendi.
- **`@katlux/providers` Application Cache Cookie Guard**: `RequestProvider` GET isteklerinde forward edilen çerez (`Cookie`) veya yetkilendirme (`Authorization`) başlığı tespit edildiğinde süreç-global `CApplicationCache`'e yazma ve okuma otomatik olarak devre dışı bırakılır; böylece kullanıcıya özel oturum verilerinin global sunucu önbelleğini zehirlemesi (Cache Poisoning) engellenir.
- **`@katlux/providers` CSessionCache Oturum İzolasyonu**: Sunucu tarafında singleton instance üzerinde tutulan `this.sessionId` memoizasyonu kaldırıldı. Oturum kimliği her SSR isteğinde izole `event.context.sessionId` üzerinden çözülür.
- **`@katlux/toolkit` Server Session Middleware**: Tüm Nuxt uygulamalarında her SSR isteği için otomatik olarak `_session_id` çerezini ve `event.context.sessionId`'yi izole eden dahili bir Nitro server middleware'i eklendi.

### Performance & Architecture
- **Large Dataset & Call Stack Protection**: `CompatRef` ve `CompatArray` (`super.push(...items)`) katmanı kaldırılarak 1.000.000 kayıtta oluşan V8 `RangeError: Maximum call stack size exceeded` hatası çözüldü. 1.000.000 kayıt alımı <50ms seviyesine düşürüldü ve O(1) sayfalama sağlandı (`large-dataset-perf.spec.ts`).
- **Breaking API Changes**:
  - `provider.pageData.value` yerine düz `provider.pageData` (`T[]`) kullanıma geçti.
  - `provider.currentPage.value` yerine düz `provider.currentPage` (`number`) kullanıma geçti.
  - Vue bileşenleri ve şablonları için `useDataProvider(provider)` köprü composable'ı ve observer deseni (`provider.subscribe()`) standardize edildi.
- **DataProvider Reaktivite Koruması**: `ADataProvider` üzerindeki `loading`, `error` ve `rowCount` alanlarına otomatik `this.notify()` tetikleyen setter'lar eklendi; böylece unutulan bildirimler nedeniyle oluşan sessiz arayüz güncellenmeme riskleri mimari düzeyde kapatıldı.

### Fixed & Hardened
- **`@katlux/block-charts` Sınır Korumaları**: `KLineChart` ve `KAreaChart` bileşenlerindeki `hoveredPoints` computed'ı içerisinden reaktif yan etki (`setHovered(-1)`) kaldırıldı; veri küçüldüğünde null ve sınır taşmalarını önleyen `if (!item) return []` korumaları eklendi.
- **`@katlux/toolkit` Runtime Preset Güvenliği**: `PresetResolver.setActivePreset` içerisindeki `useCookie` çağrısı Nuxt context dışı senaryolara karşı `try/catch` ve `document.cookie` fallback'i ile sarıldı. `PresetPlugin`'de ise watcher çağrıları `nuxtApp.runWithContext` ile korundu.
- **Paket Bağımlılıkları & Tip Doğrulaması**: `toolkit`, `block-charts` ve `block-ecommerce` paketlerindeki `"@katlux/providers": "*"` bağımlılıkları semver aralıklarına çekildi. `packages/katlux-toolkit` içerisine `env.d.ts` eklenerek paket-düzeyi TypeScript derlemesi (`tsc`) sıfır hataya ulaştırıldı.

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
