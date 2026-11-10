# [BUG-062] KMultiTabs Layout Stacking, Dynamic Tab Slot Rendering, and Split Pane Separation

- **Status**: `[x] CLOSED`
- **Priority**: `P2 (Medium)`
- **Package**: `@katlux/toolkit`, `apps/showcase`
- **Created**: `2026-11-10`
- **Closed**: `2026-11-10`
- **Related Files**:
  - `apps/showcase/pages/components/kmultitabs.vue`
  - `packages/katlux-toolkit/src/runtime/presets/default/components/KMultiTabs/KMultiTabs.vue`
  - `packages/katlux-toolkit/src/runtime/components/KMultiTabs/KMultiTabs.logic.ts`
  - `packages/katlux-toolkit/src/runtime/components/KTabs/KTabs.logic.ts`

---

## 1. Summary & Context
In the showcase page for `KMultiTabs` (`apps/showcase/pages/components/kmultitabs.vue`), dynamic tab addition and split-screen layouts had two fundamental issues:

1. **Tab Bar Stuck at Initial Tabs & Not Displaying Newly Added Tabs**:
   - `KTabs.logic.ts` computed `items` by parsing `slots.default()` once on mount. Because `slots.default()` is not a reactive dependency, `items` never updated when `KTabItem` components were added or removed dynamically via `v-for`.
   - While `KTabItem` children mounted and registered into `registeredItems`, `items` prioritized the frozen `slots.default()` snapshot. As a result, the tab bar only ever displayed the initial tabs (`[Profile] [Settings]` / `[Split Tab 1]`), even after adding Tab 3, Tab 4, etc.
2. **Split Screen Appearance & Stacking**:
   - `KGrid.showcase-grid-container` previously lacked `direction="column"`, placing toolbar and tabs side-by-side.
   - `KGrid.k-multi-tabs` lacked `:noGap="true"`, causing a 16px gap between split panes.
   - Inside each pane, `KTabs` was wrapped in default `KPanel` card styles (16px border-radius, shadows, card borders), creating two disjoint floating boxes rather than a seamless IDE-style split editor pane.

---

## 2. Root Cause Analysis & Resolution
- **Reactivity in `KTabs.logic.ts`**:
  - Updated `items` to reactively prioritize `registeredItems.value` when children mount and register.
  - Added duplicate registration guard in `registerItem(props)`.
  - Added `fallbackItems` for unit tests that push directly to `logic.items.value`.
- **Integrated Split Pane Styling in `KMultiTabs.vue`**:
  - Added `:noGap="true"` to `KGrid.k-multi-tabs`.
  - Stripped outer `KPanel` border, border-radius, and shadow inside `.k-multi-tabs-tabs` so each tab bar docks flush to the top of its pane with a subtle header border.
  - Added a clean 1px vertical border divider between split panes.
- **Showcase Updates in `kmultitabs.vue`**:
  - `openSplit` initializes the split view with the `#tab-3` (`Preview`) tab.
  - Toolbar buttons cleanly spaced using `gap="0.5rem"` without manual `.ml-10` offsets.


---

## 3. Acceptance Criteria
- [x] In `apps/showcase/pages/components/kmultitabs.vue`, `.showcase-grid-container` stacks the action toolbar on top (`direction="column"`) and `KMultiTabs` fills the remaining height.
- [x] Clicking "Add Tab" renders the new tab with visible content (title and content body) in the active pane.
- [x] Split screen panes have clear visual separation/borders between them.
- [x] Clicking "Split Screen" and "Add to Split" cleanly separates tabs into distinct left/right vertical panes with visible content.
- [x] `npm run ai:test` passes with zero regressions.

