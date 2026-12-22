# [TASK-081] Client-Side DataProvider Pre-Sorted Indexes, Web Worker Sorting, and Cache Synchronization

- **Status**: `[ ] TODO`
- **Priority**: `P3 (Low)`
- **Target Milestone**: `post-opensource`
- **Component / Package**: `@katlux/providers` (`packages/katlux-providers/**`), `@katlux/mcp-core` (`packages/katlux-mcp-core/**`), `.agents/skills/katlux-providers/**`, `apps/showcase/**`
- **Type**: `Feature`
- **Related Tasks**: TASK-080
- **Assignee**: Unassigned
- **Updated**: 2026-12-22

---

## 1. Objective

Filtering and sorting very large client-side datasets (up to 1,000,000+ rows, including encrypted datasets) on every keypress is CPU-intensive when performing full linear scans.

By introducing a `preSorted` mechanism on client-side DataProviders—either declaring that the dataset itself is already sorted or supplying/maintaining pre-sorted index arrays—filtering on a pre-sorted column (or multi-column composite index) can narrow down candidate rows via binary search / index range lookup before evaluating remaining predicates, making keypress filtering and sorting highly CPU-efficient.

---

## 2. Scope & Requirements

- 1. **Pre-Sorted Definition & Multi-Index Support (`preSorted`)**: Allow client-side DataProviders to define whether data is inherently pre-sorted (`inherent: IDataSort[]`) or provide/manage pre-sorted index permutations (`Uint32Array | number[]`). Support multiple pre-sorted indexes per DataProvider, where each index can span one or multiple columns (`fields: IDataSort[]` composite index for leftmost-prefix candidate narrowing before filtering and zero-sort fast paths when `sortList` matches).
- 2. **Pre-Sort Configuration & Web Worker Offloading**:
   - `presortOnSort` (default: `true`): Every sort operation creates/caches a pre-sorted `Uint32Array` index.
   - `presortOnFilter` (default: `false`): Filtering on a column without an existing pre-sorted index triggers creation of a pre-sorted index.
   - `presortOnSetData`: Offloads initial pre-sorting on `setData` to a Web Worker using **chunked columnar projection** (50k-row chunks yielding to the event loop, transferring only target sort column values via `Float64Array` Transferables / chunked string slices, and returning a transferred `Uint32Array` index array).
   - `presortLoading`: `'background' | 'blocking'` (default: `'background'`). Exposes reactive `isPreSorting: boolean` and `preSortProgress: IBatchProgress | undefined` when sorting in background mode, or holds `provider.loading = true` in blocking mode.
- 3. **Index-Accelerated Filtering**: Detect when filtered column(s) (`eq`, `in`, `gt`, `gte`, `lt`, `lte`, `between`, `startsWith`) match `preSorted.inherent` or a single/composite pre-sorted index array, narrowing the search space in $O(\log N)$ via binary search (`lowerBound`/`upperBound`) before evaluating remaining predicates—including on encrypted datasets (`decryptedCache` and `rangeBuckets`).
- 4. **Client-Side CRUD & Mutation Synchronization (`add`/`create`, `update`, `delete`)**: Expose `add`/`create`, `update`, and `delete` on `CFlatClientDataProvider` (inherited by `CAPIFlatClientDataProvider`) and keep all active pre-sorted index arrays accurate via binary-search insertion, targeted column-diff re-ranking, and vectorized index compaction.
- 5. **Chunked Cache Integration**: Persist pre-sorted index arrays alongside the dataset in the same `ECacheStrategy` tier using fixed-size chunks (`50,000` rows/indices per chunk under `<cacheKey>:meta`, `<cacheKey>:data:chunk:<k>`, and `<cacheKey>:index:<indexId>:chunk:<k>`). When `add`, `update`, or `delete` mutates the dataset, update only the dirty data chunk(s) and dirty index chunk(s) in both memory and cache.
- 6. **Documentation, Skills & MCP Updates**: Update all showcase documentation pages, `.agents/skills/katlux-providers` skill markdown files, and MCP introspection/schemas to document the new options, state flags, and CRUD APIs.

---

## 3. Notes

### ⚠️ Pre-Implementation Discussion Required
We **must discuss and align on the architecture before implementing** this feature:
1. **Web Worker 1M+ Row Sorting Strategy**: Transferring 1M full objects to a Web Worker is expensive. Decide between extracting/transferring only the target sort column(s) (e.g. typed arrays or flat column arrays) vs. chunked transfer, and returning only the sorted index array (`Uint32Array` / `number[]`).
2. **Loading Indicator Behavior**: Decide whether/how background Web Worker sorting triggers a loading state (`isLoading` or a dedicated indicator flag) and how user interactions behave while background pre-sorting is in progress.
3. **Mutation & Cache Sync Strategy**: Decide between incremental index patching vs. chunked updates when `add`, `update`, or `delete` operations mutate both in-memory pre-sorted indexes and persisted cache tiers.

---

## 4. Notes

### Finalized Architectural Decisions (2026-11-18)
1. **Web Worker Transfer Strategy (`presortOnSetData`)**: Use **chunked columnar projection** (e.g., 50,000 rows per chunk, yielding between chunks on the main thread). Extract only the target sort column values (via `_resolveSortValue` for encrypted `decryptedCache` / `rangeBuckets`), transfer numeric/date/boolean/bucket columns as `Float64Array` `Transferable` buffers and string columns as chunked string slices, and return the sorted `Uint32Array` permutation buffer zero-copy. Include `_preSortGeneration` cancellation and chunked main-thread fallback when `Worker` is unavailable.
2. **Loading Indicator Behavior (`presortLoading`)**: Configurable via `presortLoading: 'background' | 'blocking'` (default: `'background'`). In `'background'` mode, render page 1 immediately using natural/existing order, expose reactive `isPreSorting: boolean` and `preSortProgress: IBatchProgress | undefined` on provider state, and swap the pre-sorted index in when the worker completes. In `'blocking'` mode, hold `provider.loading = true` until worker pre-sorting finishes.
3. **Client-Side Mutation API (`add`/`create`, `update`, `delete`)**: Implement first-class `add` (aliased with `create`), `update`, and `delete` directly on `CFlatClientDataProvider` (inherited and extended by `CAPIFlatClientDataProvider`), repairing active `Uint32Array` pre-sorted indexes via binary-search insertion ($O(\log N)$), targeted column-change re-ranking, and vectorized deletion compaction / sparse tombstone handling.
4. **Chunked Cache Persistence & Mutation Sync**: Store dataset rows and `Uint32Array` pre-sorted indexes in the active `ECacheStrategy` tier using fixed-size chunks (e.g., 50,000 rows/indices per chunk key: `<cacheKey>:meta`, `<cacheKey>:data:chunk:<k>`, `<cacheKey>:index:<indexId>:chunk:<k>`). On `add`, `update`, or `delete`, synchronize only the dirty data chunk(s) and dirty index chunk(s).

---

## 5. Acceptance Criteria

- [x] Discuss and finalize architectural design with the user before starting implementation (data transfer strategy for 1M+ rows to Web Workers, loading indicator behavior, and chunked index/cache mutation details).
- [ ] Implement `preSorted` definition and API on client-side data providers supporting both inherently pre-sorted data and pre-sorted index arrays.
- [ ] Support multiple pre-sorted indexes per DataProvider and multi-column composite pre-sorted indexes for range narrowing prior to filtering.
- [ ] Optimize filter evaluation to detect and leverage matching pre-sorted column indexes for CPU-efficient keypress filtering on large (and encrypted) datasets.
- [ ] Add configuration parameters `presortOnSort` (default: `true`) and `presortOnFilter` (default: `false`).
- [ ] Add `presortOnSetData` parameter to offload sorting of large datasets (e.g. 1,000,000 rows) to Web Workers without blocking the UI (via column-only projection or chunked transfer, returning the sorted index array) with configurable loading indicator support.
- [ ] Maintain and repair pre-sorted indexes on data mutations (`add`, `update`, `delete`).
- [ ] Integrate pre-sorted indexes with DataProvider caching so pre-sorted index arrays are cached alongside dataset records in the same storage tier, and updated/invalidated (potentially in chunks for large datasets) whenever cached data is added, updated, or deleted.
- [ ] Update all documentation pages, `.agents/skills/` markdown files (`katlux-providers`), and MCP introspection/schemas to reflect the new pre-sorting capabilities and options.
