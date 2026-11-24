# [TASK-080] Optimize DataProvider Filter Evaluation Performance for Large Datasets

- **Status**: `[x] CLOSED`
- **Priority**: `P1 (High)`
- **Target Milestone**: `v0.4.0-alpha`
- **Component / Package**: @katlux/providers (`packages/katlux-providers/services/utils/filterLogic.ts`)
- **Type**: `Performance / Bugfix`
- **Related Tasks**: None
- **Assignee**: Unassigned
- **Updated**: 2026-11-23
- **Closed At**: 2026-11-23T10:05:27.892Z

---

## 1. Objective

1. **1M-Row Filter Evaluation Overhead (`filterLogic.ts`)**:
   Filtering 1,000,000 records in `CFlatClientDataProvider.setFilter()` (`large-dataset-perf.spec.ts`) takes ~4,400ms in isolation and can time out (>30,000ms) under parallel `npm run ai:test` worker load because `filterLogic.ts` evaluates the filter tree dynamically on every row, re-normalizing constant filter values and inspecting filter object keys millions of times.

---

## 2. Scope & Requirements

- Pre-normalize constant filter values, compile `IDataFilter` into a specialized predicate closure once per `setFilter()` / `verifyServerCandidateRows()` call, and optimize `normalizeFilterValue` with an ASCII fast-path.

---

## 3. Notes

### Baseline Analysis (Measured on `large-dataset-perf.spec.ts`)
- Creating 1,000,000 records + `setData()`: **~155ms**
- `setFilter()` with compound `OR` + `IN` on 1,000,000 records: **~4,402ms** (~4.4 µs per record), which can exceed the 30,000ms test timeout under parallel `npm run ai:test` worker load.
- Subsequent `setCurrentPage(2)` / `setCurrentPage(3)`: **~0.02–0.04ms** (O(1) slice from `_rowMap`).

### Root Causes Identified in `filterLogic.ts`
1. **Re-normalizing the constant filter value 2,000,000 times:**
   In `compareContains` (`packages/katlux-providers/services/utils/filterLogic.ts#L62-L64`), `normalizeFilterValue(filterValue, options)` is called on **every single row** (and for both branches of the `OR` filter = 2M times) instead of being pre-normalized once before the loop.
2. **Per-row `normalizeFilterValue(rowValue, options)`:**
   Every row's `title` and `description` goes through locale/Unicode normalization (`toLocaleLowerCase` / `normalize`), which is significantly slower than raw `.includes()`.
3. **Dynamic object inspection per row:**
   `evaluateFilter` + `compareOr` + `compareIn` dynamically inspect the filter object structure (`Object.keys` / `Object.values` / operator dispatch) 2,000,000 times instead of compiling the filter into a fast predicate once.

---

## 4. Acceptance Criteria

- [x] Pre-normalize constant `filterValue`s once per filter evaluation pass (instead of per row in `compareContains` / `compareEqual` / `compareIn`).
- [x] Compile `IDataFilter` trees into a specialized predicate function once before iterating over dataset rows (eliminating per-row `Object.keys` / `Object.values` / operator dispatch overhead).
- [x] Optimize `normalizeFilterValue` fast-path for ASCII strings when no locale/custom normalization is required.
- [x] Benchmark `large-dataset-perf.spec.ts` (1,000,000 records compound `OR` + `IN` filter) and verify significant speedup from the ~4,400ms baseline without timeout under parallel `npm run ai:test` load.
- [x] Ensure all existing `DataProvider` and `filterLogic` tests pass with identical semantics.
