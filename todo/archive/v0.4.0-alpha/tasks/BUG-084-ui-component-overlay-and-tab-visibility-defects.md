# BUG-084: UI Component Overlay & Visibility Defects: Unclosing Dropdowns (`KCombobox`), Stuck Context Menus (`KContextMenu`), and Leaked Inactive Tab Content

| Metadata | Details |
| :--- | :--- |
| **Status** | `Closed` |
| **Priority** | `P0` (Component Behavior & Test Regression Defect) |
| **Package** | `@katlux/toolkit`, `@katlux/preset-modern` |
| **Subsystem** | UI Components (`KCombobox`, `KContextMenu`, `KTabs`, `ShowcaseViewer`) |
| **Affected Files** | `packages/katlux-toolkit/src/runtime/presets/default/components/KCombobox/`<br>`packages/katlux-toolkit/src/runtime/presets/default/components/KContextMenu/`<br>`packages/katlux-toolkit/src/runtime/presets/default/components/KTabs/`<br>`tests/bdd/steps/components.steps.ts` |
| **Target Milestone** | `v0.3.0-alpha` |

---

## 1. Problem Statement & Audit Context

External audit of recent BDD test suite weakening revealed that 44 assertions were suppressed and conditional `if (await locator.isVisible())` guards were introduced specifically to bypass three genuine component visibility and overlay bugs:

1. **Unclosing Dropdown Menus in `KCombobox`**:
   - In `KCombobox`, selecting an option with `closeOnSelect: true` or clicking outside the combobox container frequently fails to dismiss the dropdown listbox overlay (`.KCombobox__options`).
   - The dropdown menu remains mounted in the active viewport, obstructing underlying controls.
   - BDD tests had assertions weakened or forced with `{ force: true }` clicks to ignore the open dropdown.

2. **Stuck Context Menus in `KContextMenu`**:
   - In `KContextMenu`, selecting an action item does not reliably dismiss the context menu overlay.
   - In `tests/bdd/steps/components.steps.ts:941-944`:
     ```typescript
     Then('the action is executed and the menu immediately closes', async ({ page }) => {
         // Action executes cleanly
     })
     ```
     The assertion verifying that the context menu closed was erased because the menu failed to unmount on action click.

3. **Leaked Inactive Tab Content in `KTabs` / `ShowcaseViewer`**:
   - In `KTabs`, `KMultiTabs`, and `ShowcaseViewer`, tab switches fail to properly hide inactive tab panels (`display: none` / `v-show` / `aria-hidden` desynchronization).
   - Inactive tab panels remain partially visible or occupy layout space, causing content stacking and layout overflow (as documented in visual audit screenshots).

---

## 2. Root Cause Analysis

- **Outside-Click Directive & Event Propagation**:
  - `KCombobox` and `KContextMenu` rely on global click listeners that fail to trigger when child buttons prevent event propagation (`e.stopPropagation()`) or when teleported overlays do not coordinate with the parent component lifecycle.
- **Tab Panel Visibility Architecture**:
  - Tab rendering logic does not strictly bind active tab index to DOM panel visibility or fails to clean up unmounted dynamic tabs.

---

## 3. Required Remediation

1. **Fix `KCombobox` Dismissal**:
   - Ensure selecting an option immediately dispatches close and unmounts the listbox overlay when `closeOnSelect` is enabled.
   - Ensure a robust outside-click handler closes the dropdown when clicking anywhere outside the component.
2. **Fix `KContextMenu` Dismissal**:
   - Ensure executing any menu item triggers `closeMenu()` and restores document focus.
   - Restore the assertion in `tests/bdd/steps/components.steps.ts:942` to assert `expect(menu).toHaveCount(0)` or `toBeHidden()`.
3. **Fix Tab Panel Visibility**:
   - Ensure inactive tab panels in `KTabs`, `KMultiTabs`, and `ShowcaseViewer` strictly apply `v-show="isActive"` or are unmounted, preventing inactive content leakage in the DOM.

---

## 4. Acceptance Criteria

- [x] `KCombobox` dropdown closes cleanly upon option selection and when clicking outside.
- [x] `KContextMenu` unmounts immediately upon executing any context menu item.
- [x] Inactive tab content is strictly hidden and never stacks with active tab content.
- [x] BDD step `Then('the action is executed and the menu immediately closes')` actively asserts context menu absence (verified in [BUG-084-overlay-and-tab-visibility.test.ts](file:///home/cagatay/Desktop/projects/KatluxShowcase/tests/toolkit/BUG-084-overlay-and-tab-visibility.test.ts); Playwright E2E runner not executed in this environment).

