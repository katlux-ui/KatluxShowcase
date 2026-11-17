# BUG-074: Toolkit Virtual Dataset & Scroller: Permanent Page Fetch Lockout on Error, Sequential LoadMore Server Virtual Bottleneck, and Function itemHeight CSS Desync

| Metadata | Details |
| :--- | :--- |
| **Status** | `[x] CLOSED` |
| **Priority** | `P0` (UI Freezes, Infinite Skeletons & Layout Broken) |
| **Package** | `@katlux/toolkit`, `@katlux/preset-modern` |
| **Subsystem** | Virtual Dataset (`useVirtualDataset`, `useVirtualScroll`, `KDatatable`) |
| **Affected Files** | `packages/katlux-toolkit/src/runtime/composables/useVirtualDataset.ts`<br>`packages/katlux-toolkit/src/runtime/composables/useVirtualScroll.ts`<br>`packages/katlux-preset-modern/src/runtime/components/KDatatable/KDatatable.vue`<br>`packages/katlux-toolkit/src/runtime/presets/default/components/KDatatable/KDatatable.vue` |
| **Target Milestone** | `v0.3.0-alpha` |

---

## 1. Problem Statement & Audit Context

Audit of virtual scrolling and virtual dataset composables identified severe failure handling, performance bottlenecks, and CSS variable injection bugs:

1. **Failed Virtual Page Fetch Is Never Retried & Permanently Locks Skeletons (`useVirtualDataset.ts:414-418`)**:
   - In `useVirtualDataset.ts`:
     ```typescript
     // L428:
     requestedPages.add(page)
     // L414-418 in processPageQueue:
     } else {
         requestedPages.delete(nextPage)
     }
     } catch (err) {
         console.warn('[useVirtualDataset] processPageQueue error:', err)
     }
     ```
   - If an error occurs while fetching or decrypting a page (transient network glitch, rate limit, decryption failure), the execution jumps directly to `catch (err)`.
   - `requestedPages.delete(nextPage)` is **not executed**!
   - Because `requestedPages.has(page)` remains permanently `true`, future scroll events ignore this page. The page is permanently locked in an empty skeleton placeholder until the user manually changes the filter or sort!
2. **Server Data Providers Cannot Perform Random-Access Virtual Scrolling (`useVirtualDataset.ts:445-466`)**:
   - The virtual scroll container height is calculated based on the full `rowCount` (e.g. 100,000 rows = 4,000,000px height).
   - However, when the user drags the scrollbar down to row 50,000, `useVirtualDataset` only calls `dp.loadMore()` (`L460`).
   - `dp.loadMore()` is strictly sequential: it requests page 2, then page 3, etc.
   - The viewport at row 50,000 remains completely blank until all 2,500 preceding pages have been sequentially requested and downloaded into browser memory!
3. **SSR Setup Triggers Virtual Loading on Server (`useVirtualDataset.ts:479-481`)**:
   - In `useVirtualDataset.ts`:
     ```typescript
     watch([startIndex, endIndex, () => datasetItems.value.length, dpBridge.stateVersion, () => unref(options.virtualScroll)], () => {
         ensureVisiblePagesLoaded()
     }, { immediate: true })
     ```
   - `{ immediate: true }` without an `if (typeof window === 'undefined') return` guard causes `ensureVisiblePagesLoaded()` to fire during server-side rendering setup in Nuxt.
   - This starts unexpected background page fetches on the server after SSR HTML has already begun serialization.
4. **Function `itemHeight` Writes Source Code into CSS Variables & Breaks Row Heights (`KDatatable.vue`, `useVirtualScroll.ts:147-160`)**:
   - In `preset-modern` `KDatatable.vue:251-258`:
     ```typescript
     const rowHeight = `${props.itemHeight || 50}px`
     ...
     '--k-datatable-row-height': rowHeight
     ```
   - If `props.itemHeight` is passed as a function `(item, index) => number`, `${props.itemHeight || 50}px` writes `"(item, index) => ...px"` into the CSS custom property!
   - CSS rejects the variable, and table rows revert to default fixed heights (`height: 40px` in `tbody tr`), while the virtual scroller computes variable spacer offsets via prefix-sums (`useVirtualScroll.ts:156`). The virtual scroll position and table rows immediately desynchronize.

---

## 2. Root Cause Analysis

### 2.1. Unhandled Rejection in Page Queue
`requestedPages.delete(nextPage)` was placed in the `else` branch of successful resolution rather than in `finally` or within error recovery handlers.

### 2.2. Missing Window Page Indexing for Server Virtual Scrolling
`useVirtualDataset` did not compute `Math.floor(visibleStart / pageSize) + 1` to directly request the visible page window on server providers.

### 2.3. Missing SSR Guard on Watcher
Client-only virtual windowing watchers were configured with `immediate: true` without verifying client execution context.

### 2.4. Raw Function Interpolation in Style Computation
CSS variable assignment failed to guard against non-numeric `itemHeight` values.

---

## 3. Implementation Requirements

1. **Delete Failed Pages from `requestedPages` in Catch/Finally (`useVirtualDataset.ts`)**:
   - On fetch or decryption rejection, remove `nextPage` from `requestedPages` so subsequent scroll intersections or retry timers can re-request the page.
2. **Support Direct Page Windowing for Server Providers (`useVirtualDataset.ts`)**:
   - When scrolling to arbitrary offsets on server providers, calculate the exact target page range `[startPage, endPage]` and fetch only the visible pages without requiring all preceding pages to be downloaded.
3. **Guard Virtual Fetch Watcher During SSR (`useVirtualDataset.ts`)**:
   - Check `if (typeof window === 'undefined') return` before invoking `ensureVisiblePagesLoaded()` during component setup.
4. **Dynamic Item Height CSS Variable Safety**:
   - In `KDatatable.vue`, check `typeof props.itemHeight === 'number'` before setting `--k-datatable-row-height`.
   - When dynamic row heights are used, ensure individual rows use inline heights or measured DOM heights rather than a single fixed CSS variable.

---

## 4. Verification & Testing Criteria

- [x] Error recovery test: Simulate a network error on page 3 fetch; verify scrolling away and back re-requests page 3 and resolves successfully.
- [x] Random access test: Drag virtual scroll to row 50,000 on a server provider; verify page ~2,500 is requested immediately without downloading pages 1 through 2,499.
- [x] SSR test: Render `<KDatatable virtual-scroll ...>` on Nuxt SSR; verify no asynchronous `loadMore` calls fire on the server.
- [x] Dynamic height test: Pass `itemHeight: (item, index) => (index % 2 === 0 ? 60 : 40)`; verify CSS variables do not contain function source code and row positions match spacers.
- [x] Run full test suite: `npm run ai:test`.

