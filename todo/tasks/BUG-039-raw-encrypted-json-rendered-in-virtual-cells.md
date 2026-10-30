# [BUG-039] Raw Encrypted JSON Envelope Rendered in Virtual Table Cells Post-Sort

- **Status**: `[x] CLOSED`
- **Priority**: `P2 (Major / UI & Security)`
- **Target Milestone**: `v0.3.0-alpha`
- **Component / Package**: `@katlux/toolkit` / `KDatatable.vue`, `KDataIterator.vue`
- **Related Files**: `packages/katlux-toolkit/src/runtime/presets/default/components/KDatatable/KDatatable.vue:413, 471-488`, `packages/katlux-toolkit/src/runtime/presets/default/components/KDataIterator/KDataIterator.vue:168`
- **Assignee**: Unassigned

---

## Description

In `KDatatable.vue` with field-level encryption and virtual scrolling:
1. Rows on pages that have not yet been delivered or decrypted reside in `virtualRows` as raw encrypted objects.
2. In the template: `{{ row[field] }}` prints `{"__encrypted":true,"ciphertext":"...","iv":"..."}` directly into table cells if the row hasn't finished decrypting.
3. The cache invalidation watcher intended to reset decrypted caches on sorting reads from a non-reactive getter on a `__v_skip` provider instance (`KDatatable.vue:413`).
4. Consequently, after invoking `setSortList()`, previously un-decrypted rows remain in their raw JSON encrypted state until the user triggers a filter change or forces a component remount.

---

## Acceptance Criteria

1. **Skeleton / Mask Placeholder for Un-decrypted Virtual Cells**:
   - In cell rendering, if a field value matches `isEncrypted(val)`, display a loading skeleton or mask placeholder rather than dumping raw JSON ciphertext into the user interface.
2. **Reactive Sort Invalidation**:
   - Ensure the cache invalidation watcher properly triggers when `dataProvider.sortList` changes, ensuring newly sorted virtual window slices are queued for decryption immediately.
3. **Automated Unit Tests**:
   - Add a test verifying that sorting a virtual encrypted table clears the stale delivered rows cache and initiates decryption for the active viewport.
