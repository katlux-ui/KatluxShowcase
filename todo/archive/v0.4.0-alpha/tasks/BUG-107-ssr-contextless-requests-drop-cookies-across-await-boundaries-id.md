# [BUG-107] SSR Contextless Requests Drop Cookies Across Await Boundaries

- **Status**: `[x] CLOSED`
- **Priority**: `P1 (High)`
- **Target Milestone**: `v0.4.0-alpha`
- **Component / Package**: @katlux/providers (`packages/katlux-providers/**`), @katlux/toolkit (`packages/katlux-toolkit/**`)
- **Type**: `Bugfix`
- **Related Tasks**: BUG-098, BUG-100
- **Assignee**: Unassigned
- **Updated**: 2026-11-19

---

## 1. Objective

When a `DataProvider` or `RequestProvider` is instantiated in `<script setup>` without an explicit `{ context }` option, `ADataProvider` (`ADataProvider.ts:307-309`) does not capture the ambient SSR context synchronously at construction time.

`RequestProvider.registerRequest` (`RequestProvider.ts:270-399`) queues `options` without synchronously resolving and attaching `context` before `RequestProvider.executeAll()` defers or before `CAPIFlatServerDataProvider` `await`s `prepareOutboundFilter` (`CAPIFlatServerDataProvider.ts:103`).

Once execution crosses an `await` boundary (and without an `AsyncLocalStorage` fallback in Nitro `session.ts`), Nuxt's synchronous `unctx` context is gone, `useRequestEvent()` returns `null`, and the SSR request is sent without `Cookie` headers (`RequestProvider.ts:270-440`, `requestIdentityHelpers.ts:143-227`).

---

## 2. Scope & Requirements

- Capture ambient SSR context synchronously in `ADataProvider` constructor, `RequestProvider` constructor, and at the entry of `RequestProvider.registerRequest()`, plus provide an `AsyncLocalStorage`-backed H3 event fallback in the Nitro session middleware.

---

## 3. Acceptance Criteria

- [x] Capture ambient SSR context (`resolveEffectiveContext` / `AsyncLocalStorage` in Nitro server middleware) synchronously during `ADataProvider` / `RequestProvider` instantiation and at the top of `RequestProvider.registerRequest()` (before queuing or awaiting async hooks like `prepareOutboundFilter`) so SSR requests created without an explicit `{ context }` option preserve the H3 `event` across `await` boundaries and forward `Cookie` headers on same-origin SSR calls.
- [x] Restore `selectedRows?: TRow[]`, `selectAll?: boolean`, `unselectedRows?: TRow[]`, and `selectAllScope?: 'page' | 'all'` on `IDataProviderState<TRow>` (`packages/katlux-providers/services/types/data.ts:75-90`) and support reading/updating them in `ADataProvider.getState()`, `setState()`, `serializeState()`, and `deserializeState()`.
- [x] Restore the `page-change` emit alongside `update:currentPage` in `KProductList.vue` (`packages/katlux-block-ecommerce/src/runtime/components/KProductList/KProductList.vue:81-84`) and `KProductList.logic.ts` (`KProductList.logic.ts:22-25, 114-121`).
- [x] Convert `ADataProvider.locale` (`packages/katlux-providers/services/DataProvider/ADataProvider.ts:18`) into a reactive getter/setter (plus `setLocale(locale?: string)`) that marks `_sortDirty = true`, `_filterDirty = true`, and invalidates `CTreeClientDataProvider._sortedNodeIdsCache` / `_filteredNodesCache` when changed at runtime, and falls back to the active platform/i18n locale when unset.
- [x] Add unit tests verifying: (a) contextless SSR DataProvider/RequestProvider requests after an `await` still forward incoming `Cookie` headers, (b) `IDataProviderState` preserves `selectedRows` and `selectAll` through `getState`/`setState`, (c) `KProductList` emits both `update:currentPage` and `page-change`, and (d) runtime `provider.locale` changes re-sort client/tree providers with the new locale.
