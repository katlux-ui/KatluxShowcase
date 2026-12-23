# Changelog

All notable changes to the Katlux monorepo packages and showcase application will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

> **Encryption Format Convention (`[Encryption Format]`):** During `@alpha`, the encrypted payload envelope, KDF defaults, AAD scheme, streaming header, and blind-index token format are not frozen and may change between alpha releases. Any release that alters the encrypted data format **must** flag the entry with **`[Encryption Format]`**, preserve envelope/index metadata for older records (`alg`, `kid`, `kdf`, `iter`, `salt`, `aad`, `aadScheme`, `*_bidx_version`), and provide a tested migration path (`reencryptDataset` / `reencryptBatch` / `CKeyManager`) in the **Migrating Encrypted Data Between Katlux Versions** guide (`/providers/encryption/migration`).

---

## [Unreleased]

### Added
- **MCP 3-Package Split**: Split `@katlux/mcp` into three focused packages: `@katlux/mcp-core`, `@katlux/mcp-helper`, and `@katlux/mcp-workflow`.
- **`[Encryption Format]` PBKDF2 Default Iterations (`@katlux/providers`)**: Increased default PBKDF2 key derivation iterations from `310,000` to `600,000`. Existing envelopes carrying `iter: 310000` remain decryptable and upgrade automatically to `600,000` rounds via `reencryptDataset` / `reencryptBatch`.
- **`[Encryption Format]` Envelope AAD Scheme Metadata & Version Migration Guide (`@katlux/providers`)**: Added `aadScheme` (`'canonical-field-v1'`, `'request-context-v1'`, `'explicit'`) to `IEncryptedPayload` envelopes, documented the alpha encryption migration policy across `SECURITY.md`, `@katlux/providers` README, and the showcase **Migrating Encrypted Data Between Katlux Versions** guide (`/providers/encryption/migration`), and added regression tests against previous-alpha ciphertext fixtures.
- **Alpha Releases (`alpha.147`–`alpha.151`)**: Published `@katlux/toolkit` `0.1.1-alpha.147` through `0.1.1-alpha.151` (with corresponding workspace package updates across `@katlux/providers` `0.1.1-alpha.138`, `@katlux/preset-modern` / `@katlux/block-charts` / `@katlux/block-ecommerce` `0.1.1-alpha.125`, `@katlux/preset-dark` `0.1.1-alpha.56`, and `@katlux/mcp-*` `0.1.0-alpha.30`). All 9 package `latest` dist-tags now match `@alpha`.
- **Workflow Tasks CLI (`@katlux/mcp-workflow`)**: Added `katlux-tasks` CLI (`npm run tasks`) and companion tests/docs for schema-enforced task inspection and lifecycle management outside MCP.
- **Showcase Nitro Caching & Build Updates**: Added optional GET-only Nitro response caching helper (`nitroCache.ts`) to reduce cold-start CPU on showcase demo endpoints, configured Nitro esbuild target `es2020`, and upgraded build devDependencies (`@nuxt/module-builder` `^1.0.4`, `unbuild` `^3.6.1`).
- **Release Readiness & Changelog Automation (`publish.mjs`)**: Added `validateChangelog()`, Conventional Commits parser (`parseConventionalCommit()`), and automated changelog section generation (`generateChangelogSection()` / `syncChangelog()`) with snapshot rollback safety prior to npm publication.
- **Package Documentation & Licensing**: Standardized `README.md` (with version and license badges) and `LICENSE` (`Apache-2.0`) across all nine publishable monorepo packages, including `@katlux/preset-dark`, `@katlux/block-charts`, `@katlux/block-ecommerce`, `@katlux/mcp-core`, `@katlux/mcp-helper`, and `@katlux/mcp-workflow`.
- **Single-Warn Deprecation Helper (`MultiTabs`)**: Consolidated `<MultiTabs>` component alias warnings onto `warnDeprecatedOnce()` so dev-mode deprecation notices log once per session.

### Removed
- **Deprecated Legacy Event Compatibility Aliases (`@katlux/toolkit`, `@katlux/block-ecommerce`)**: Removed `createLegacyEventEmitter` and deprecated legacy event aliases (`@page-change`, `@update:page`, `@update:itemsPerPage`, `@search-change` on `KDataIterator`; `@change` on `KDatePicker`, `KCombobox`, and `KTreePicker`; `@scroll-state-change` on `KCombobox` and `KTreePicker`; `@task-change` on `KGantt`) in favor of canonical `update:*` events. (`KProductList` `@page-change` remains supported.)

---

## [0.3.0-alpha] - 2026-11-16

### Package Manifest
| Package | Version |
| :--- | :--- |
| `@katlux/toolkit` | `0.1.1-alpha.146` |
| `@katlux/providers` | `0.1.1-alpha.133` |
| `@katlux/preset-modern` | `0.1.1-alpha.120` |
| `@katlux/preset-dark` | `0.1.1-alpha.51` |
| `@katlux/block-charts` | `0.1.1-alpha.120` |
| `@katlux/block-ecommerce` | `0.1.1-alpha.120` |
| `@katlux/mcp` | `0.1.0-alpha.25` |

### ⚠ Breaking API Changes & Deprecations
- **Pure Vue 3 `update:*` Event Standardization**:
  - **`KProductList` (`@katlux/block-ecommerce`)**: Standardized on `@update:currentPage` (with `@page-change` retained for compatibility; also removed duplicate emission loops via microtask deduplication).
  - **`KDatatable` (`@katlux/toolkit`)**: Removed `@page-change`, `@sort-change`, and `@filter-change` in favor of `@update:currentPage`, `@update:sortList`, and `@update:filter`.
  - **Bridged Deprecation Aliases (Grace Period — Next Major Removal)**: The following legacy events remain bridged via `createLegacyEventEmitter` and emit a single dev-mode `console.warn` when a legacy listener is bound:
    - `KDataIterator`: `@page-change` / `@update:page` → use `@update:currentPage`; `@update:itemsPerPage` → use `@update:pageSize`; `@search-change` → use `@update:search`.
    - `KDatePicker` & `KTreePicker`: `@change` → use `@update:modelValue`.
    - `KCombobox` & `KTreePicker`: `@scroll-state-change` → use `@update:scrollState`.
    - `KGantt`: `@task-change` → use `@update:task`.
    - `<MultiTabs>` component → use `<KMultiTabs>`.
- **Provider Selection State**:
  - `selectedRows` and `selectAll` remain available on `IDataProviderState` (alongside component `v-model:selectedRows` / `v-model:selectAll` / `selectAllScope` and `useVirtualDataset`).
- **`[Encryption Format]` Cryptographic Defaults & Searchable Encryption Hardening (`@katlux/providers`)**:
  - `extractable` now defaults to `false` for derived/imported WebCrypto keys.
  - `kdf: 'none'` with raw passphrase strings is rejected when `strict: true` is active.
  - Removed the legacy in-house SQL string generator from `rewriteEncryptedFilters`; unsupported operators on blind-indexed fields now throw explicitly instead of falling back to plaintext or leaking queries.
  - Range bucketing (`encryptRange` / shadow bucketing) enforces minimum bucket width guards (`minBucketWidth`) and restricts sensitive field patterns unless explicitly opted in, with documented leakage boundaries.
- **Nuxt Module `autoAiReference` Opt-In (`@katlux/toolkit`)**:
  - `autoAiReference` now defaults to `false` so `nuxt dev` never modifies consumer repositories unexpectedly. Opt in via `nuxt.config.ts` or run `npx @katlux/toolkit@alpha katlux-ai-init --all`.

### Added
- **Rogue-Admin Cryptographic Defenses (`@katlux/providers`)**: Context-bound AEAD with dynamic AAD (`aadFields`, `aad` callback), strict decryption mode with algorithm whitelisting (`allowedKids`), multi-key keyring rotation (`CKeyManager`), atomic account key re-wrapping, canonical JSON (JCS) grant signing, and domain-separated key derivation (`deriveAuthAndEncryptionKeys`).
- **Streaming AEAD & Key Lifecycle (`@katlux/providers`)**: Web Streams chunked AEAD encryption for large payloads, TOFU key pinning & reset attestations, multi-KID blind index resolution, and pluggable batch re-encryption (`reencryptDataset` / `reencryptBatch`).
- **MCP Workspace Intelligence (`@katlux/mcp`)**: Added `katlux_inspect_project` (AST/SFC cross-stack slice inspection, SQL/ORM detection, workaround indexing, line-range indexing), `katlux_query` consolidated lookup tool, `katlux_validate_code`, and scaffolding tools.
- **On-Demand Batch Ingestion & Virtualization (`@katlux/providers`, `@katlux/toolkit`)**: Added `batchLoad: "onDemand"` and sequential `batchSize` streaming; unified `KTree` and `KDatatable` virtualization onto `useVirtualDataset` with side-channel windowing and reactive prop access.
- **Component & CI Enhancements**: Added `KDatePicker` range mode (`range`, `viewCount`, `quickPresets`), `KDataIterator` grid/list layout toggle, `KLoader` status `label` prop, `KTreeView` cascade selection with indeterminate state, `npm run ai:check`, `npm run ai:test`, and real Vitest coverage thresholds (`npm run test:coverage`).

### Fixed & Hardened
- Fixed offline `RequestQueue` key leakage for binary payloads and request AAD replay validation.
- Fixed server provider trigram candidate post-verification, client provider encrypted sorting with locale-aware `Intl.Collator`, and `_decryptedCache` invalidation on `update()`, `delete()`, `refresh()`, and `setData()`.
- Fixed `KCombobox` / `KContextMenu` overlay dismissal, inactive `KTabItem` content leakage, `KBulkActions` minification-safe predicate detection, `KMultiTabs` prop forwarding, and `KGantt` SSR hydration mismatches.
- Hardened `publish.mjs` with pre-build version bumping, per-package OTP retry, topological cascade abort, and npm dist-tag pre-release protection.

---

## [0.2.0-alpha] - 2026-10-06

### Package Manifest
| Package | Version |
| :--- | :--- |
| `@katlux/toolkit` | `0.1.1-alpha.120` |
| `@katlux/providers` | `0.1.1-alpha.106` |
| `@katlux/preset-modern` | `0.1.1-alpha.97` |
| `@katlux/preset-dark` | `0.1.1-alpha.28` |
| `@katlux/block-charts` | `0.1.1-alpha.97` |
| `@katlux/block-ecommerce` | `0.1.1-alpha.97` |

### ⚠ Breaking API Changes
- **`@katlux/toolkit` Calendar Prop Standardization**:
  - Removed `calendarDefinedDays` and `calendarMarkedDays` props from `KDatePicker` and `KDateTimePicker` to unify prop naming with `KCalendar`.
  - Both components now exclusively use concise `definedDays` and `markedDays`.

### Added
- **Layout, Notifications, Forms & Presets (`@katlux/toolkit`)**: Added `KLayout` preset slot architecture, `KToast` / `KToastContainer` queue (`useToast`), `useKatluxForm` with Zod validation, and `create-preset` CLI scaffolding.
- **Tree & Component Virtualization (`@katlux/toolkit`)**: Virtualized `KTreeView`, `KTree`, `KTreePicker`, `KDatatable`, and `KDataIterator` with sticky headers and WAI-ARIA keyboard navigation.
- **Provider Security & Encryption Suite (`@katlux/providers`)**: Client-side & in-flight payload encryption (`CWebCryptoEncryptionProvider`, `CNodeCryptoEncryptionProvider`, `CWebCryptoAESCBCProvider`), `CServerSessionCache`, `CBrowserSessionCache`, `CCookieCache`, `sanitizeHtml`, and timerless watermark cache eviction.
- **MCP Server Initial Release (`@katlux/mcp`)**: Introduced Model Context Protocol server for Katlux components, providers, tokens, and icons.

### Fixed & Hardened
- Eliminated `CompatRef` / `CompatArray` call-stack crash on 1M+ datasets, fixed SSR request dedup/cookie session isolation, and resolved chart canvas hover redraw loops and `Math.random()` SSR hydration mismatches.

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
- **Component Development Rules**: Updated workspace rules in `.agents/rules/rules.md` and `.agents/skills/KATLUX_INDEX.md` enforcing mandatory unit tests, WAI-ARIA standards, translation-first labels without prop bloat, and CSS variable styling across all components, presets, and blocks.
- **KAlert Component**: Added full implementation supporting 4 visual types (`info`, `success`, `warning`, `danger`), optional `title` header, dismissible state with fade animation, and `@dismiss` event.
- **KCalendar Week View**: Implemented `KCalendarWeek` component supporting week-grid layout, current date highlighting, and day selection. Added multi-month view (`:viewCount="3"`) and week view examples to the documentation.
- **E-Commerce Blocks Navigation**: Added E-Commerce Overview route (`/blocks/ecommerce`) to sidebar navigation for easy accessibility.
- **White-Labeling & Data Provider Docs**: Added detailed explanations of HSL CSS design tokens, dynamic preset theme/template swapping, multi-tenant SaaS integration strategies, and the 6 built-in data caching strategies to the Showcase homepage (`index.vue`).

### Changed
- **Showcase Code Blocks**: Standardized all `<pre>` tags inside `CodeBlock` components with `v-pre` directives to prevent Vue template compiler slot parsing errors.
- **Mobile Responsiveness**: Improved responsive grid layouts, card widths, and code block overflow handling across all showcase pages.

### Removed
- **Unused Search Tree Components**: Removed stubbed `KSearchTree` and `KSearchTreeDropdown` components; search functionality will be integrated directly via DataProvider filter parameters in a future release.

---

## Migration Guide (`v0.1.x` → `v0.2.x` → `v0.3.x`)

### 1. `v0.1.x` → `v0.2.x`
- **DataProvider Reactive Properties**:
  ```ts
  // Before (v0.1.x)
  const rows = provider.pageData.value
  const page = provider.currentPage.value

  // After (v0.2.x+)
  const rows = provider.pageData
  const page = provider.currentPage
  // Inside Vue components, use the composable bridge:
  const { pageData, currentPage } = useDataProvider(() => provider)
  ```
- **Calendar Props (`KDatePicker`, `KDateTimePicker`)**:
  ```vue
  <!-- Before -->
  <KDatePicker :calendarDefinedDays="defined" :calendarMarkedDays="marked" />
  <!-- After -->
  <KDatePicker :definedDays="defined" :markedDays="marked" />
  ```

### 2. `v0.2.x` → `v0.3.x`
- **Pure Vue 3 `update:*` Events**:
  - `KProductList`: replace `@page-change="handler"` with `@update:currentPage="handler"`.
  - `KDatatable`: replace `@page-change`, `@sort-change`, `@filter-change` with `@update:currentPage`, `@update:sortList`, `@update:filter`.
  - `KDataIterator` *(bridged with dev warning)*: migrate `@page-change` / `@update:page` → `@update:currentPage`, `@update:itemsPerPage` → `@update:pageSize`, `@search-change` → `@update:search`.
  - `KDatePicker` / `KTreePicker` *(bridged with dev warning)*: migrate `@change` → `@update:modelValue`.
  - `KCombobox` / `KTreePicker` *(bridged with dev warning)*: migrate `@scroll-state-change` → `@update:scrollState`.
  - `KGantt` *(bridged with dev warning)*: migrate `@task-change` → `@update:task`.
  - `<MultiTabs>` *(bridged with dev warning)*: rename component tags to `<KMultiTabs>`.
- **Component Selection State**:
  - Replace `provider.state.selectedRows` / `provider.state.selectAll` with component bindings `v-model:selectedRows`, `v-model:selectAll`, and `selectAllScope`.
- **Encryption & Range Bucketing (`@katlux/providers`)**:
  - Pass explicit `kdf: 'pbkdf2'` (default) instead of `kdf: 'none'` when using passphrase strings in strict mode.
  - When configuring range bucketing (`encryptRange`), supply an explicit `minBucketWidth` above the minimum guard and avoid bucketing restricted PII fields without explicit opt-in.
- **Nuxt Dev AI Reference Sync (`@katlux/toolkit`)**:
  - `autoAiReference` now defaults to `false`. Run `npx @katlux/toolkit@alpha katlux-ai-init --all` once or opt in via `katluxToolkit: { autoAiReference: true }` in `nuxt.config.ts`.
