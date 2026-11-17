# DEBT-037: Data Providers & Toolkit Architecture: Selection State Modernization, SSR Cookie Passthrough, and Locale-Aware Sorting

| Metadata | Details |
| :--- | :--- |
| **Status** | `[x] CLOSED` |
| **Priority** | `P2` (Architecture Hygiene & Ecosystem Consistency) |
| **Package** | `@katlux/providers`, `@katlux/toolkit` |
| **Subsystem** | Data Providers / Selection State / SSR Cookies / String Sorting |
| **Affected Files** | `packages/katlux-providers/services/DataProvider/CFlatClientDataProvider.ts`<br>`packages/katlux-providers/services/DataProvider/CAPIFlatServerDataProvider.ts`<br>`packages/katlux-providers/services/RequestProvider/RequestProvider.ts`<br>`packages/katlux-toolkit/src/runtime/components/KTree/KTree.logic.ts`<br>`packages/katlux-toolkit/src/runtime/components/KProductList/KProductList.logic.ts` |
| **Target Milestone** | `v0.4.0-alpha` |

---

## 1. Problem Statement & Context

External audit highlighted several secondary architectural debts and deprecation gaps:

1. **`IDataProviderState.selectedRows` & `selectAll` Removed Without Deprecation Period**:
   - Consumers upgrading from older Katlux versions experience runtime property misses if relying on `dataProvider.state.selectedRows` instead of the newer `useVirtualDataset` selection model.
2. **Contextless SSR Requests Bypass Shared Cache but Omit Authentication Cookies**:
   - Server-side data provider fetches without explicit request context bypass cache to avoid cross-tenant leakage, but omit forwarded session/cookie headers.
3. **Sorting Comparators Lack Locale-Awareness by Default**:
   - In-memory column sorting in client data providers defaults to standard ASCII string comparisons rather than utilizing the application's active `locale` or `Intl.Collator`.
4. **`KProductList` Removed `page-change` Event Without Documentation**:
   - The `@page-change` event was dropped from `KProductList` in favor of standard pagination, breaking custom pagination listeners.

---

## 2. Implementation Requirements

1. **Selection State Compatibility Shim**:
   - Provide read-only getters for `selectedRows` and `selectAll` on `IDataProviderState` forwarding to active selection state where applicable.
2. **SSR Context Cookie Passthrough**:
   - Support automatic cookie header forwarding when running inside Nuxt SSR event contexts (`useRequestHeaders(['cookie'])`).
3. **Locale-Aware String Sorting**:
   - Pass `this.options.locale` into sorting comparators and use `Intl.Collator(locale, { numeric: true })` for human-expected collation (e.g. Turkish dotted I, German umlauts, natural numeric sorting).
4. **`KProductList` Event Deprecation Alias**:
   - Re-emit `@page-change` alongside `update:page` with a development-mode deprecation notice.

---

## 3. Verification & Testing Criteria

- [x] Test sorting with Turkish locale: verify Turkish characters sort according to Turkish alphabet order.
- [-] ~~Test selection state shim on data providers.~~ *(Intentionally dropped per maintainer decision: downstream projects will migrate directly to `getState()`, `useVirtualDataset` / `v-model:selectedRows` / `v-model:selectAll`, and `@update:currentPage` instead of keeping deprecated shims or `@page-change` aliases.)*
- [x] Test SSR request cookie forwarding when request event is provided.

