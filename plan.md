# Katlux Audit Remediation & Hardening Plan (Post-Encryption Phase)

This document provides the exhaustive verification matrix and phase-by-phase implementation plan for the audit findings reported across **Toolkit (Virtual Scroll, Layout & Form)**, **Data Layer & Caching**, **Showcase, Test Infrastructure & Publishing Tools**, and **Minor Findings**.

---

## 1. Audit Findings Status & Verification Matrix

### Section A: Toolkit — Virtual Scrolling, Layout & Form

| ID | Component / Area | Description | Verified Status in Codebase | Source Reference |
|---|---|---|---|---|
| **T1** | `useVirtualScroll` · `KDataIterator` · `KTree` | **Viewport height circular feedback loop**: `max-height` is set to measured content height via `--virtual-container-height`. When filtered to 3 rows, container shrinks; removing filter keeps container locked at 3 rows forever. | **STILL EXISTS** | [`useVirtualScroll.ts:107-114, 198`](packages/katlux-toolkit/src/runtime/composables/useVirtualScroll.ts#L107-L114), [`KDataIterator.vue:194`](packages/katlux-toolkit/src/runtime/presets/default/components/KDataIterator/KDataIterator.vue#L194) |
| **T2** | `KDataIterator` | **Row gap offset drift**: Container has CSS `gap: 10px`, but `useVirtualScroll` calculates spacers assuming 0px gap, accumulating ~1000px displacement over 100 rows. | **STILL EXISTS** | [`KDataIterator.vue:198`](packages/katlux-toolkit/src/runtime/presets/default/components/KDataIterator/KDataIterator.vue#L198) |
| **T3** | `useVirtualScroll` | **Variable item height unimplemented**: `getItemHeight` is declared in options but never called in spacer or viewport calculations; all math uses `baseItemHeight`. | **STILL EXISTS** | [`useVirtualScroll.ts:67-73, 138-220`](packages/katlux-toolkit/src/runtime/composables/useVirtualScroll.ts#L67-L73) |
| **T4** | `useKatluxForm` · `KCombobox` · `KDatePicker` · `KCheckbox` | **onBlur never reaches form engine**: Global component wrappers pass `$attrs` to root `div`, no component emits `blur`, so `mode: 'onBlur'` never validates until form submission. | **STILL EXISTS** | [`useKatluxForm.ts:382-388`](packages/katlux-toolkit/src/runtime/composables/useKatluxForm.ts#L382-L388), [`KCombobox.global.vue:93`](packages/katlux-toolkit/src/runtime/components/KCombobox/KCombobox.global.vue#L93) |
| **T5** | `useKatluxForm` | **Double-submit guard, async validation race, bracket path mismatch**: `handleSubmit` lacks `isSubmitting` guard; async validations lack sequence counter (stale overwrite); `items[0].name` path does not match `items.0.name` error keys. | **STILL EXISTS** | [`useKatluxForm.ts:184, 199, 280-285, 365, 417-445`](packages/katlux-toolkit/src/runtime/composables/useKatluxForm.ts#L417-L445) |
| **T6** | `KTree` | **Global querySelector for keyboard focus**: Uses `document.querySelector('.KTree .tree-node[tabindex="0"]')`, stealing focus from other tree instances on the same page. | **STILL EXISTS** | [`KTree.vue:253, 266`](packages/katlux-toolkit/src/runtime/presets/default/components/KTree/KTree.vue#L253) |
| **T7** | `KDatatable` | **Sticky header collision & hardcoded row height**: `scrollToIndex` does not offset sticky `thead` height; row height is hardcoded `height: 40px` instead of `var(--virtual-item-height, 40px)`. | **STILL EXISTS** | [`KDatatable.vue:256-275, 315`](packages/katlux-toolkit/src/runtime/presets/default/components/KDatatable/KDatatable.vue#L315) |
| **T8** | `KCheckbox` · `KDatatable` | **Item comparison falls back to object reference**: `getId` uses `id ?? _id ?? item` instead of provider's configured `idKey` (e.g. `'code'`), causing rows to appear unchecked after refetch. | **STILL EXISTS** | [`KCheckbox.vue:42-47`](packages/katlux-toolkit/src/runtime/presets/default/components/KCheckbox/KCheckbox.vue#L42-L47), [`KDatatable.vue:157-161`](packages/katlux-toolkit/src/runtime/presets/default/components/KDatatable/KDatatable.vue#L157-L161) |
| **T9** | `KLayout` | **100vh lock & iOS toolbar clipping**: `height: 100vh; overflow: hidden` breaks window-level scroll listeners (IntersectionObserver, scroll-to-top) and clips on iOS Safari (needs `100dvh` and optional window-scroll mode). | **STILL EXISTS** | [`KLayout.vue:20-25`](packages/katlux-toolkit/src/runtime/presets/default/components/KLayout/KLayout.vue#L20-L25) |
| **T10** | `KBulkActions` · `KToast` · `KGantt` · `KPagination` | **Miscellaneous Toolkit edge cases**: `KBulkActions` arity check `(rows) => ...` broken; `KToast` has redundant `role="alert"` + `aria-live`; `KGantt` references undefined `globalThis.useState`; `KPagination` forbids refresh on current page click. | **STILL EXISTS** | [`KBulkActions.logic.ts:26`](packages/katlux-toolkit/src/runtime/components/KBulkActions/KBulkActions.logic.ts#L26), [`KToast.vue:7-8`](packages/katlux-toolkit/src/runtime/presets/default/components/KToast/KToast.vue#L7-L8), [`KGantt.logic.ts:159`](packages/katlux-toolkit/src/runtime/components/KGantt/KGantt.logic.ts#L159), [`KPagination.logic.ts:137`](packages/katlux-toolkit/src/runtime/components/KPagination/KPagination.logic.ts#L137) |

---

### Section B: Data Layer, Caching & Ecommerce

| ID | Component / Area | Description | Verified Status in Codebase | Source Reference |
|---|---|---|---|---|
| **D1** | `CServerSessionCache` | **O(N) full session scan on every set()**: When reaching `MAX_SERVER_SESSIONS`, it runs a full synchronous purge over all 5,000 sessions on every single write, instead of O(1) LRU eviction of the oldest session. | **STILL EXISTS** | [`CServerSessionCache.ts:66-73, 215-217`](packages/katlux-providers/services/CacheProvider/CServerSessionCache.ts#L215-L217) |
| **D2** | `RequestProvider` | **Context-less server requests fall back to process-global in-flight map**: When `useRequestEvent()` is unavailable, in-flight map falls back to static `RequestProvider.requestsInFlight`, cross-deduplicating across distinct users on server. | **STILL EXISTS** | [`RequestProvider.ts:236-250`](packages/katlux-providers/services/RequestProvider/RequestProvider.ts#L236-L250) |
| **D3** | `CTreeClientDataProvider` | **O(k²) sibling sorting**: Inner loop performs `find` and `includes` over arrays for each row, resulting in ~2.5 billion operations on 50k nodes upon sorting. | **STILL EXISTS** | [`CTreeClientDataProvider.ts:204-208`](packages/katlux-providers/services/DataProvider/CTreeClientDataProvider.ts#L204-L208) |
| **D4** | `KProductList` · `ADataProvider` | **Dual immediate watcher reset race**: Passing `currentPage` and `pageSize` resets `currentPage` back to `1` because `setPageSize` forcibly calls `this._currentPage = 1`. | **STILL EXISTS** | [`KProductList.logic.ts:96-106`](packages/katlux-block-ecommerce/src/runtime/components/KProductList/KProductList.logic.ts#L96-L106), [`ADataProvider.ts:462-469`](packages/katlux-providers/services/DataProvider/ADataProvider.ts#L462-L469) |
| **D5** | `RequestProvider` · Cache Providers | **21 September carryovers**: Server auth hash pushed before `|GET` preventing client SSR hydration reuse; `CAPITreeClientDataProvider` ignores `cacheStrategy`/`cacheLifetime`; `CIndexedDBCache` does not enforce `maxSizeBytes`; `CLocalStorageCache` reads all keys on every `set()`. | **STILL EXISTS** | [`RequestProvider.ts:320-324`](packages/katlux-providers/services/RequestProvider/RequestProvider.ts#L320-L324), [`CAPITreeClientDataProvider.ts:20-28`](packages/katlux-providers/services/DataProvider/CAPITreeClientDataProvider.ts#L20-L28), [`CLocalStorageCache.ts:75-84, 251`](packages/katlux-providers/services/CacheProvider/CLocalStorageCache.ts#L75-L84) |
| **D6** | Server Data Providers & Charts | **Chart single-page drawing**: Server providers draw 1 page. **Architectural confirmation by User**: By design, server providers draw 1 page to support future charting features (pagination, zooming/virtual navigation). To fetch entire dataset, use `pageSize: -1` or client-side providers. | **BY DESIGN** (Document in skills & docs) | [`scatter.get.ts`](apps/showcase/server/api/charts/scatter.get.ts), [`katlux-components`](.agents/skills/katlux-components/SKILL.md), [`katlux-providers`](.agents/skills/katlux-providers/SKILL.md) |

---

### Section C: Showcase, Test Infrastructure & Publishing Tools

| ID | Component / Area | Description | Verified Status in Codebase | Source Reference |
|---|---|---|---|---|
| **S1** | BDD Test Suite | **86% empty step definitions**: `tests/bdd/steps/features.steps.ts` has 1412 lines and 280 steps with zero `expect` statements (passing even on HTTP 500). | **STILL EXISTS** | [`features.steps.ts`](tests/bdd/steps/features.steps.ts) |
| **S2** | Form Demo Page | **Stale submitForm binding after changeMode()**: `changeMode()` re-instantiates `useKatluxForm` but does not re-bind `@submit.prevent="submitForm"`, submitting old instance. | **STILL EXISTS** | [`form.vue:322-358`](apps/showcase/pages/components/form.vue#L322-L358) |
| **S3** | `publish.mjs` | **Premature OTP prompt before preflight**: OTP is requested minutes before running test suite and 6 package builds, causing OTP expiry before first npm publish. Lacks partial release recovery / dist-tag add. | **STILL EXISTS** | [`publish.mjs:275-285`](publish.mjs#L275-L285) |
| **S4** | Showcase API Mutation Endpoints | **Scoped cache invalidation on global storage**: Server mutation endpoints only clear cache for caller session (`removeByPrefix(..., event)`), leaving stale data in other user sessions for 1 hour. | **STILL EXISTS** | [`exampleDataList.put.ts:44-48`](apps/showcase/server/api/exampleDataList.put.ts#L44-L48) |
| **S5** | Root `tsconfig.json` | **`apps/**` excluded from CI typecheck**: Showcase code (~4,400 lines) is excluded from `npm run typecheck`, allowing silent type regressions. | **STILL EXISTS** | [`tsconfig.json:32`](tsconfig.json#L32) |

---

### Section D: Minor & Edge Findings

| ID | Component / Area | Description | Verified Status in Codebase | Source Reference |
|---|---|---|---|---|
| **M1** | `useKatluxForm` | `aria-invalid` and `aria-describedby` missing from `register()`; `dirtyFields` never clears to false when reverting to initial value; `transform: Number` converts empty string to `0`. | **STILL EXISTS** | [`useKatluxForm.ts:355-389`](packages/katlux-toolkit/src/runtime/composables/useKatluxForm.ts#L355-L389) |
| **M2** | `KDatatable` Virtual Table | Stripe parity flips/jitters during scroll; row key falls back to window index instead of `startIndex + index`; `ResizeObserver` initialized even when `virtualScroll: false`; `isRowSelected` is O(N*M) per render. | **STILL EXISTS** | [`KDatatable.vue:154, 160, 318`](packages/katlux-toolkit/src/runtime/presets/default/components/KDatatable/KDatatable.vue#L154) |
| **M3** | `RequestProvider` & Queue | Dead duplicate `if (options?.key)` block; queue flush sets forbidden `document.cookie` header instead of `credentials: 'include'`; dead-letter capacity silently drops entries via `slice(1)`; `KLineChart` hover dot remains enlarged after mouseleave during zoom. | **STILL EXISTS** | [`RequestProvider.ts:285-289, 308-312`](packages/katlux-providers/services/RequestProvider/RequestProvider.ts#L285-L289), [`RequestQueue.ts:458-459, 504`](packages/katlux-providers/services/RequestProvider/RequestQueue.ts#L458-L459) |
| **M4** | Showcase & Docs | `scatter.vue:196` has broken ternary `'Alpha' : 'Alpha'`; `IProviderEncryptionOptions.vue` omits `kid`, `aad`, `lazy`, `sync`, `valueEncryption`, and asymmetric key fields in API table; `tests/setup.ts` globally monkey-patches `registerRequest` and `$fetch`. | **STILL EXISTS** | [`scatter.vue:196`](apps/showcase/pages/blocks/charts/scatter.vue#L196), [`IProviderEncryptionOptions.vue:105-168`](apps/showcase/pages/providers/interfaces/IProviderEncryptionOptions.vue#L105-L168), [`tests/setup.ts:87-115`](tests/setup.ts#L87-L115) |

---

## 2. Phase-by-Phase Implementation Plan

### Phase 1: Virtual Scrolling & Layout Enhancements (`@katlux/toolkit`)

1. **Fix Viewport Shrink/Grow Feedback Loop (`T1`, `T3`)**:
   - In `packages/katlux-toolkit/src/runtime/composables/useVirtualScroll.ts`:
     - Maintain an `initialContainerHeight` / `maxContainerHeight` separate from dynamic `viewportHeight`.
     - Do NOT write measured `viewportHeight` back into `--virtual-container-height` if it creates an artificial ceiling on CSS `max-height`.
     - Implement dynamic `getItemHeight(item, index)` calculation in `useVirtualScroll`: build prefix-sum offset index when `options.itemHeight` is a function, supporting variable row heights.
     - Only attach `ResizeObserver` when `isVirtual.value` is true (`M2`).
2. **Fix KDataIterator Gap Drift (`T2`)**:
   - In `packages/katlux-toolkit/src/runtime/presets/default/components/KDataIterator/KDataIterator.vue`:
     - Incorporate `gap` (default `10px`) into virtual spacer calculations or apply margins directly to items rather than container flex gap, preventing spacer drift over 100+ items.
3. **Fix KLayout Viewport & Scrolling Model (`T9`)**:
   - In `packages/katlux-toolkit/src/runtime/presets/default/components/KLayout/KLayout.vue`:
     - Use `min-height: 100dvh` instead of hardcoded `height: 100vh; overflow: hidden;` as default.
     - Add `scrollMode?: 'window' | 'container'` prop (default `'container'` for backward compatibility, `'window'` for standard window scroll).
4. **Fix KTree Keyboard Focus Scoping (`T6`)**:
   - In `packages/katlux-toolkit/src/runtime/presets/default/components/KTree/KTree.vue`:
     - Scope query selectors to `treeRef.value?.querySelector(...)` instead of global `document.querySelector(...)`.
5. **Fix KDatatable Sticky Header & Parity Shimmer (`T7`, `M2`)**:
   - In `packages/katlux-toolkit/src/runtime/presets/default/components/KDatatable/KDatatable.vue`:
     - Factor sticky `thead` offset into `scrollToIndex`.
     - Bind `tr { height: var(--virtual-item-height, 40px); }`.
     - Compute row stripe class based on `(startIndex + index) % 2 === 0` to eliminate stripe flickering during scroll.
     - Use `startIndex + index` as fallback key in `getRowKey` instead of window-relative index.
     - Optimize `isRowSelected` using a reactive `Set<string | number>` for O(1) row selection lookup.

---

### Phase 2: Form Engine (`useKatluxForm`) & Form Components

1. **Form Blur Event Propagation (`T4`)**:
   - In `packages/katlux-toolkit/src/runtime/components/KCombobox/KCombobox.global.vue`, `KDatePicker.global.vue`, and `KCheckbox.global.vue`:
     - Forward `blur` events from underlying inputs/trigger buttons: emit `'blur', $event`.
2. **Double Submit & Async Validation Race Guard (`T5`, `M1`)**:
   - In `packages/katlux-toolkit/src/runtime/composables/useKatluxForm.ts`:
     - In `handleSubmit`: `if (isSubmitting.value) return` guard at the top.
     - Add sequence counter `let currentValidationId = 0` to cancel/ignore stale async validation responses.
     - Normalize path keys: map `items[0].name` <-> `items.0.name` bidirectionally so nested errors bind seamlessly.
     - In `register()`:
       - Add `aria-invalid` (`errors.value[path] ? 'true' : 'false'`) and `aria-describedby` (`errors.value[path] ? `${path}-error` : undefined`).
       - Calculate `dirtyFields[path] = !deepEqual(val, initialValues[path])` so fields revert to clean when restored.
       - Guard `transform: Number`: `newVal === '' || newVal === null || newVal === undefined ? '' : Number(newVal)` to prevent converting empty string to `0`.
3. **Fix Showcase Form Demo (`S2`)**:
   - In `apps/showcase/pages/components/form.vue`:
     - In `changeMode()`, re-assign `submitForm = form.handleSubmit(...)` or invoke form submit dynamically via a stable wrapper.

---

### Phase 3: Data Layer, Caching & Deduplication (`@katlux/providers`)

1. **CServerSessionCache O(1) Eviction (`D1`)**:
   - In `packages/katlux-providers/services/CacheProvider/CServerSessionCache.ts`:
     - When `storage.size >= MAX_SERVER_SESSIONS`, evict the single oldest session via `storage.delete(storage.keys().next().value)` in O(1) instead of triggering a full synchronous 5,000-session iteration.
     - Keep periodic sweeping budgeted at interval ops.
2. **Server In-Flight Process Isolation (`D2`)**:
   - In `packages/katlux-providers/services/RequestProvider/RequestProvider.ts`:
     - When on server and `useRequestEvent()` is unavailable, do NOT fall back to shared `RequestProvider.requestsInFlight`. Disable cross-request deduplication or create an ephemeral request map to prevent cross-user dedup leaks.
3. **CTreeClientDataProvider O(k) Sorting (`D3`)**:
   - In `packages/katlux-providers/services/DataProvider/CTreeClientDataProvider.ts`:
     - Build a Map index `nodeMapById` / `nodeMapByRow` before sorting to eliminate `find()` and `includes()` inside the sort loop, reducing complexity from O(k²) to O(k).
4. **KProductList & ADataProvider Dual Watcher Fix (`D4`)**:
   - In `packages/katlux-block-ecommerce/src/runtime/components/KProductList/KProductList.logic.ts`:
     - Coordinate initial props watcher to avoid double loading and avoid wiping `currentPage` when `pageSize` is initialized.
   - In `ADataProvider.ts`:
     - Allow `setPageSize(size, resetPage = true)` so initial configuration does not clobber requested `currentPage`.
5. **RequestProvider & Cache Storage Cleanups (`D5`, `M3`)**:
   - In `RequestProvider.ts`:
     - Fix cache key format: place auth hash consistently or align SSR payload key matching so client hydration hits cache.
     - Remove dead duplicate `if (options?.key)` block.
   - In `CAPITreeClientDataProvider.ts`:
     - Wire `requestProvider.setCacheProvider` and `requestProvider.setCacheLifetime` in constructor.
   - In `CIndexedDBCache.ts`:
     - Enforce `maxSizeBytes` quota during cache writes.
   - In `CLocalStorageCache.ts`:
     - Remove synchronous `localStorage.getItem` scan of all keys on every `set()`. Use cached size tracking and evict on `QuotaExceededError`.
   - In `RequestQueue.ts`:
     - Use `credentials: 'include'` instead of manually writing to forbidden `Cookie` request header.
     - Emit event / log warning when dead-letter queue evicts entries at max capacity.

---

### Phase 4: Showcase Demos, Documentation & AI Skills Sync

1. **Document Chart Server-Side Provider Behavior (`D6`)**:
   - In `.agents/skills/katlux-components/SKILL.md`, `.agents/skills/katlux-providers/SKILL.md`, and chart showcase pages:
     - Document developer instruction: "Server-side data providers draw one page by design to accommodate future zooming, virtual navigation, and pagination. For full unpaginated charting, configure `pageSize: -1` or use client-side providers (`CFlatClientDataProvider`)."
2. **Fix Showcase Demo Pages & Types (`M4`, `S4`)**:
   - In `apps/showcase/pages/blocks/charts/scatter.vue`: Fix line 196 `i < 25 ? 'Alpha' : 'Beta'`.
   - In `apps/showcase/pages/providers/interfaces/IProviderEncryptionOptions.vue`: Complete property table with `kid`, `aad`, `lazy`, `sync`, `valueEncryption`, `publicKey`, `recipientPublicKey`, `curve`, `info`.
   - In `apps/showcase/server/api/exampleDataList.put.ts`: Clear global cache properly upon mutation so multi-tenant/multi-session reads reflect updates.

---

### Phase 5: Build, Test Infrastructure & Publishing Tools

1. **publish.mjs OTP & Preflight Ordering (`S3`)**:
   - In `publish.mjs`:
     - Run `runPreflight()` (vitest + package builds) FIRST.
     - Prompt for npm 2FA OTP code *immediately before* the actual `npm publish` execution loop.
     - Add `dist-tag add` helper and error guidance on partial release failure.
2. **Root Typecheck Inclusion (`S5`)**:
   - In `tsconfig.json`:
     - Configure typecheck to validate `apps/showcase` or establish dedicated `typecheck:apps` gate.
3. **Clean Test Setup & BDD Steps (`S1`, `M4`)**:
   - In `tests/setup.ts`:
     - Remove global stubbing of `registerRequest` and `$fetch` that masked real provider execution, replacing with scoped mocks.
   - In `tests/bdd/steps/features.steps.ts`:
     - Add genuine Playwright assertions (`expect(...)`) to replace empty no-op step stubs.

---

## 3. Verification & Validation Gates

1. **Targeted Unit Tests**:
   - Run virtual scroll, form, caching, and provider unit tests.
2. **Typecheck Gate**:
   - Execute `npm run typecheck` across all packages and apps with 0 errors.
3. **Build Gate**:
   - Execute `npm run build:packages` (all 6 packages built successfully).
4. **Full Regression Suite**:
   - Execute `npm test` (all 179+ test files, 1034+ tests passing).
5. **AI Skills & Reference Guides**:
   - Verify `.agents/skills/katlux-components/SKILL.md` and `katlux-providers/SKILL.md` are updated with chart provider single-page architecture and `pageSize: -1` guidance.
