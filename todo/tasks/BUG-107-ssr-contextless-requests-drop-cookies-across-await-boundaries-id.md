# [BUG-107] SSR Contextless Requests Drop Cookies Across Await Boundaries, IDataProviderState Missing selectedRows/selectAll, KProductList Missing page-change Emit & Non-Reactive locale Property

- **Status**: `[ ] TODO`
- **Priority**: `P1 (High)`
- **Target Milestone**: `v0.4.0-alpha`
- **Component / Package**: `@katlux/providers` (`packages/katlux-providers/**`), `@katlux/toolkit` (`packages/katlux-toolkit/**`), `@katlux/block-ecommerce` (`packages/katlux-block-ecommerce/**`)
- **Type**: `Bugfix`
- **Related Tasks**: BUG-098, BUG-100
- **Assignee**: Unassigned

---

## 1. Objective

Several remaining regressions and edge cases from the evaluation ("Kalanlar") are still unresolved:

1. **Contextless SSR requests lose ambient Nuxt/H3 event across `await` boundaries and go without cookies (`RequestProvider.ts:270-440`, `requestIdentityHelpers.ts:143-227`, `ADataProvider.ts:307-309`, `session.ts`)**:
   - When a `DataProvider` or `RequestProvider` is instantiated in `<script setup>` without an explicit `{ context }` option, `ADataProvider` (`L307-309`) does not capture the ambient SSR context synchronously at construction time.
   - `RequestProvider.registerRequest` (`L270-399`) queues `options` without synchronously resolving and attaching `context` before `RequestProvider.executeAll()` defers or before `CAPIFlatServerDataProvider` `await`s `prepareOutboundFilter` (`CAPIFlatServerDataProvider.ts:103`).
   - Once execution crosses an `await` boundary (and without an `AsyncLocalStorage` fallback in Nitro `session.ts`), Nuxt's synchronous `unctx` context is gone, `useRequestEvent()` returns `null`, and the SSR request is sent without `Cookie` headers.
2. **`IDataProviderState.selectedRows` / `selectAll` removed (breaking change) (`packages/katlux-providers/services/types/data.ts:75-90`, `ADataProvider.ts:485-570`)**:
   `selectedRows` and `selectAll` (along with `unselectedRows` and `selectAllScope`) are still missing from `IDataProviderState` and `ADataProvider.getState()` / `setState()`.
3. **`page-change` emit removed from `KProductList` (`packages/katlux-block-ecommerce/src/runtime/components/KProductList/KProductList.vue:81-84`, `KProductList.logic.ts:22-25, 114-121`)**:
   `KProductList` only defines and emits `update:currentPage` and `update:pageSize`; `page-change` was removed, breaking backward compatibility for listeners on `@page-change`.
4. **Runtime `provider.locale` mutation does not mark sort/filter dirty (`ADataProvider.ts:18`, `CFlatClientDataProvider.ts:335, 418`, `CTreeClientDataProvider.ts:120`)**:
   While `sortLogic.ts` now uses `Intl.Collator(locale, { numeric: true })`, `ADataProvider.locale` is a plain property rather than a setter or `setLocale()` method, so changing `provider.locale` after initial load does not set `_sortDirty = true` / `_filterDirty = true` or invalidate `_sortedNodeIdsCache`.
*(Note: Chart default `fetchAll` is tracked in `BUG-100`, and raw passphrases as process-global unbounded `Map` keys is tracked in `BUG-098`.)*

---

## 2. Scope & Requirements

- 1. Capture ambient SSR context synchronously in `ADataProvider` constructor, `RequestProvider` constructor, and at the entry of `RequestProvider.registerRequest()`, plus provide an `AsyncLocalStorage`-backed H3 event fallback in the Nitro session middleware.
- 2. Restore `selectedRows`, `selectAll`, `unselectedRows`, and `selectAllScope` on `IDataProviderState` and `ADataProvider` state lifecycle methods (`getState`, `setState`, `serializeState`, `deserializeState`).
- 3. Re-add `(e: 'page-change', page: number): void` to `KProductList.vue` and `KProductList.logic.ts`.
- 4. Add a `locale` getter/setter and `setLocale()` on `ADataProvider` that marks sort/filter dirty and invalidates tree sort caches.

---

## 3. Acceptance Criteria

- [ ] Capture ambient SSR context (`resolveEffectiveContext` / `AsyncLocalStorage` in Nitro server middleware) synchronously during `ADataProvider` / `RequestProvider` instantiation and at the top of `RequestProvider.registerRequest()` (before queuing or awaiting async hooks like `prepareOutboundFilter`) so SSR requests created without an explicit `{ context }` option preserve the H3 `event` across `await` boundaries and forward `Cookie` headers on same-origin SSR calls.
- [ ] Restore `selectedRows?: TRow[]`, `selectAll?: boolean`, `unselectedRows?: TRow[]`, and `selectAllScope?: 'page' | 'all'` on `IDataProviderState<TRow>` (`packages/katlux-providers/services/types/data.ts:75-90`) and support reading/updating them in `ADataProvider.getState()`, `setState()`, `serializeState()`, and `deserializeState()`.
- [ ] Restore the `page-change` emit alongside `update:currentPage` in `KProductList.vue` (`packages/katlux-block-ecommerce/src/runtime/components/KProductList/KProductList.vue:81-84`) and `KProductList.logic.ts` (`KProductList.logic.ts:22-25, 114-121`).
- [ ] Convert `ADataProvider.locale` (`packages/katlux-providers/services/DataProvider/ADataProvider.ts:18`) into a reactive getter/setter (plus `setLocale(locale?: string)`) that marks `_sortDirty = true`, `_filterDirty = true`, and invalidates `CTreeClientDataProvider._sortedNodeIdsCache` / `_filteredNodesCache` when changed at runtime, and falls back to the active platform/i18n locale when unset.
- [ ] Add unit tests verifying: (a) contextless SSR DataProvider/RequestProvider requests after an `await` still forward incoming `Cookie` headers, (b) `IDataProviderState` preserves `selectedRows` and `selectAll` through `getState`/`setState`, (c) `KProductList` emits both `update:currentPage` and `page-change`, and (d) runtime `provider.locale` changes re-sort client/tree providers with the new locale.
