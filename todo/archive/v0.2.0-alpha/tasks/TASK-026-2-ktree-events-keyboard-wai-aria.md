# [TASK-026-2] KTree — Global → Preset Event Binding & WAI-ARIA Keyboard Accessibility

- **Status**: `[x] COMPLETED`
- **Priority**: `P1 (High)`
- **Parent Epic**: `[TASK-026]` (file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/archive/completed-tasks/TASK-026-toolkit-component-behavior-tests.md)
- **Target Milestone**: `Next Release`
- **Component / Package**: `@katlux/toolkit` (`KTree`, `KTree.logic.ts`), `@katlux/preset-modern`
- **Assignee**: Antigravity
- **Depends on**: `[BUG-012]`, `[BUG-013]`

---

## Description
Validate end-to-end event propagation between `KTree.global.vue` and its preset implementations (`KTree.vue`), and ensure full keyboard navigation compliance with the WAI-ARIA Tree View pattern.

Mount `KTree.global.vue` with the real default preset and a real `CTreeClientDataProvider`.

## Target Test Files
- `tests/toolkit/KTree.events.test.ts` (14 passing tests)

## Test Cases
### 1. Event Propagation
- [x] Clicking a node makes the consumer receive, **exactly once each and in order**: `update:modelValue`, `update:selectedNode`, `select`, `node-click`, each with the node payload.
- [x] Clicking the toggle chevron makes the consumer receive `node-toggle` **exactly once** and `update:expandedNodes` with a `Set` or array containing the id.
- [x] `v-model:expandedNodes` round-trip: parent-controlled expansion state renders the correct children, and toggling updates the parent ref.
- [x] `v-model:searchtext` emits `update:searchtext`, and the tree filters.
- [x] `disabled: true`: clicking emits nothing.
- [x] **Custom preset**: Register a minimal custom preset emitting only `select`; no Vue "extraneous non-emits event listeners" warning appears.
- [x] **Slots forwarded**: Custom `#node` slot renders inside the preset with expected scope props.

### 2. WAI-ARIA Keyboard Compliance
- [x] `ArrowRight`: on a closed parent, expand; on an open parent, move focus to the first child; on a leaf, do nothing.
- [x] `ArrowLeft`: on an open parent, collapse; on a child or closed node, move focus to the parent.
- [x] `Home` / `End`: move focus to first / last visible node.
- [x] `aria-selected` present on the selected `treeitem`.
- [x] `role="group"` wrapping children in non-virtual mode. In virtual mode, check `aria-setsize` / `aria-posinset`.
- [x] No double tab stops from inner `role="region"` with `tabindex="0"`.
- [x] Focus stays visible in virtual mode (e.g. `End` on 5,000-node tree scrolls to last node and sets `document.activeElement`).

## Acceptance Criteria
- [x] Concrete tests passing without flaky assertions or tautologies (`14/14` passed in `tests/toolkit/KTree.events.test.ts`).
- [x] Keyboard handlers for `ArrowRight`, `ArrowLeft`, `ArrowDown`, `ArrowUp`, `Home`, `End`, `Enter`, and `Space` verified with `@keydown.stop` and roving tabindex.
- [x] Documented keyboard additions in showcase docs (`apps/showcase/pages/components/tree.vue`) and `katlux-components` skill (`.agents/skills/katlux-components/SKILL.md`).

## Resolution Summary
1. **Event Emission & Forwarding Pipeline**:
   - In `packages/katlux-toolkit/src/runtime/components/KTree/KTree.logic.ts`, synchronized `props.expandedNodes` bidirectionally with `props.dataProvider.expandedNodes` (invalidating visible caches and triggering `updatePageData()` and `notify()`).
   - Standardized `selectNode` to emit in strict order: `update:modelValue` -> `update:selectedNode` -> `select` -> `node-click`.
   - Updated `toggleNode` to emit `node-toggle` and `update:expandedNodes` exactly once, preserving Array vs Set formats based on consumer binding.
   - Forwarded `modelValue` and `selectedNode` through `KTree.global.vue` templateProps to presets.
   - Added `immediate: true` support in `useDataProvider.ts` and `KTree.logic.ts` so `v-model:searchtext` filters tree pageData immediately without debounce lag in programmatic/test workflows.
2. **Preset Registry & Slots**:
   - Enhanced `packages/katlux-toolkit/src/runtime/composables/usePresetComponent.ts` to support registering preset components by base component name (`'KTree'`) in addition to relative paths (`./components/KTree/KTree.vue`).
   - Validated `#node`, `#item`, and `#default` slot forwarding with `{ node, data }` scoped bindings across recursive hierarchical and virtual nodes.
3. **WAI-ARIA Tree View Keyboard Navigation & Structure**:
   - Implemented recursive `KTreeNodeItem.vue` rendering `.tree-node[role="treeitem"]` with children wrapped in `.tree-node-group[role="group"]` in standard non-virtual mode.
   - Decorated flat virtual rows with `aria-level`, `aria-setsize`, and `aria-posinset` computed via sibling grouping map.
   - Removed `role="region"` and `tabindex="0"` from the inner virtual container to eliminate double tab stops. Roving tabindex ensures only the single active node has `tabindex="0"`.
   - Added full keyboard handling (`ArrowRight`, `ArrowLeft`, `ArrowDown`, `ArrowUp`, `Home`, `End`, `Enter`, `Space`) with `@keydown.stop` to prevent parent element event bubbling.
   - Supported auto-scrolling with viewport offset clamping in virtual mode so pressing `End` on 5,000 nodes scrolls to the end, mounts the item, and retains focus.
4. **Documentation**:
   - Updated `.agents/skills/katlux-components/SKILL.md` with complete KTree props, events, slots, and WAI-ARIA keyboard navigation table.
   - Updated showcase documentation in `apps/showcase/pages/components/tree.vue` with `#node` slot and dedicated WAI-ARIA Keyboard Navigation table.
