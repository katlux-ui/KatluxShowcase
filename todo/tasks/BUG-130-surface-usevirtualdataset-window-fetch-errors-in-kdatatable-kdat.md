# [BUG-130] Surface useVirtualDataset window fetch errors in KDatatable, KDataIterator, and KTree presets

- **Status**: `[ ] TODO`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `v0.6.0-alpha`
- **Parent Task**: `TASK-250` (This task is a subtask of TASK-250.)
- **Component / Package**: `@katlux/toolkit` & `@katlux/preset-modern` (virtual dataset preset templates)
- **Type**: `Bugfix`
- **Assignee**: Unassigned
- **Created At**: 2026-12-13T14:42:16.109Z
- **Updated**: 2026-12-13

---

## 1. Objective

`useVirtualDataset` populates `error` (`windowError.value ?? dpBridge.error.value`) and replaces skeletons on failed pages with `{ __error: true, __skeleton: false, error }` placeholder rows in `displayRows`. However, none of the virtual dataset preset templates destructure `error` from `useVirtualDataset` or render a fallback state for `row.__error` rows:
- `packages/katlux-toolkit/src/runtime/presets/default/components/KDatatable/KDatatable.vue` (L46-63, L177-204)
- `packages/katlux-preset-modern/src/runtime/components/KDatatable/KDatatable.vue` (L46-58, L180-206)
- `packages/katlux-toolkit/src/runtime/presets/default/components/KDataIterator/KDataIterator.vue` (L43-50, L189-204)
- `packages/katlux-toolkit/src/runtime/presets/default/components/KTree/KTree.vue` (L15-60, L166-175)

When a virtual window fetch rejects, `row.__encrypted` is falsy so cells/items render blank with zero visible error feedback to the user.

---

## 2. Scope & Requirements

- packages/katlux-toolkit/src/runtime/presets/default/components/KDatatable/KDatatable.vue — destructure `error` from `useVirtualDataset` and render a visible error row/state when `row?.__error` is true
- packages/katlux-preset-modern/src/runtime/components/KDatatable/KDatatable.vue — mirror `row?.__error` / `error` handling in the modern preset template
- packages/katlux-toolkit/src/runtime/presets/default/components/KDataIterator/KDataIterator.vue — destructure `error` and render a fallback error indicator for `row?.__error` items
- packages/katlux-toolkit/src/runtime/presets/default/components/KTree/KTree.vue — destructure `error` and render a fallback error indicator for `row?.__error` virtual rows
- Add unit tests verifying failed virtual window fetches surface visible error state and clear on retry

---

## 3. Acceptance Criteria

- [ ] Default and modern KDatatable presets, KDataIterator, and KTree consume `error` from `useVirtualDataset` and render an explicit error state (or `#error` fallback) for `row.__error` rows instead of silent blank rows
- [ ] Failed virtual rows cannot be confused with loaded empty records and recover cleanly when retried (e.g. scrolling away and back or clicking retry)
- [ ] Unit tests verify failed virtual window fetches surface visible error state in KDatatable, KDataIterator, and KTree and clear upon retry
- [ ] Affected showcase docs, MCP manifests (`npm --workspace=@katlux/mcp-helper run build:manifests`), and `.agents/skills/katlux-components/**` are updated if needed; `npm run ai:test` and `npm run ai:check` pass
