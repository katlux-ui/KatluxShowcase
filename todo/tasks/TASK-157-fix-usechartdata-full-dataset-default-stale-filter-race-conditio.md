# [TASK-157] Fix useChartData full-dataset default, stale filter race condition, and tree server cache

- **Status**: `[ ] TODO`
- **Priority**: `P1 (High)`
- **Target Milestone**: `post-opensource`
- **Assignee**: Unassigned
- **Created At**: 2026-11-26T01:50:48.262Z
- **Updated**: 2026-11-26

---

## 1. Objective

1. Default full-dataset download: `useChartData` downloads the entire dataset by default, and none of the 6 chart components expose an option to disable this behavior.
2. Race condition / stale results: Refetching is triggered without waiting for provider debounce or cancelling in-flight requests. Because the query signature is stamped *after* awaiting, a late-arriving unfiltered result overwrites data even while a filter is active (reproduced).
3. Missing error & loading states: Errors are swallowed and there is no loading state exposed/handled.
4. Tree server provider issues: On `CTreeServerDataProvider`, charts still show only a single page, and the unpaginated cache remains stale after `refresh(true)` and mutations.

---

## 2. Scope & Requirements

- `block-charts/composables/useChartData.ts:147-155, 170-179, 216-217`
- `CFlatServerDataProvider.ts:556`
- `CTreeServerDataProvider.ts:789-797`
- All 6 chart components in `block-charts`

---

## 3. Acceptance Criteria

- [ ] Add an option across all 6 chart components (and useChartData) to control/disable full-dataset fetching.
- [ ] Stamp the query signature before awaiting, cancel or ignore stale in-flight requests, and coordinate with provider debounce so late unfiltered results cannot overwrite active filtered data.
- [ ] Expose and handle loading and error states instead of swallowing errors.
- [ ] Fix CTreeServerDataProvider so charts can access full/unpaginated data properly and invalidate/update the unpaginated cache on refresh(true) and mutations.
