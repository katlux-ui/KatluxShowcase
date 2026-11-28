# [TASK-175] Fix minor evaluation issues (warnings, date format/overflow, KDataIterator init, deepClone, duplicate emit, any count)

- **Status**: `[x] CLOSED`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `post-opensource`
- **Assignee**: Unassigned
- **Created At**: 2026-11-26T01:53:58.802Z
- **Updated**: 2026-11-28

---

## 1. Objective

Collection of minor UI evaluation issues:\n1. Production deprecation warnings: Deprecation warnings are printed to the browser console in production builds as well as development.\n2. Range selection focus loss: In range selection, losing focus between two clicks erases the first selected date.\n3. Text models ignore `format`: Text-based date/input models ignore the configured `format`.\n4. Date overflow: `02-31-2026` silently overflows to March 3 instead of being rejected as invalid.\n5. KDataIterator initial props: `KDataIterator` ignores `page` and `itemsPerPage` values on initial mount.\n6. Form `deepClone`: `deepClone` fixed `Date`, but still turns `File` and `Map` instances into `{}`.\n7. Duplicate `update:selectedRows`: `update:selectedRows` is emitted twice.\n8. Type safety regression: `: any` count increased by net +60.

---

## 2. Scope & Requirements

Toolkit, presets, and form/iterator/date components

---

## 3. Notes

Removed unactionable item #9 (historical git commit title remarks) from original evaluation draft.

---

## 4. Acceptance Criteria

- [x] Gate deprecation warnings behind dev-only checks so they do not print in production.
- [x] Preserve the first date on focus loss during range selection.
- [x] Respect format in text models and reject invalid calendar dates like 02-31-2026 instead of overflowing to March 3.
- [x] Respect initial page and itemsPerPage in KDataIterator and emit update:selectedRows only once per change.
- [x] Preserve File and Map (and similar built-ins) in form deepClone.
- [x] Reduce net : any additions.
