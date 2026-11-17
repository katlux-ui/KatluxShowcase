# DEBT-046: Audit & Refactor `HTMLElement` Reference and DOM Query Usage for Custom Preset Safety

| Metadata | Details |
| :--- | :--- |
| **Status** | `[x] CLOSED` |
| **Priority** | `P2` (Preset Architecture Portability & Component Resilience) |
| **Package** | `@katlux/toolkit`, `@katlux/preset-modern` |
| **Subsystem** | Components (`K*.logic.ts`, `K*.global.vue`, `presets/default/components/*`), Directives, Composables |
| **Affected Files** | `packages/katlux-toolkit/src/runtime/` (full component & preset audit scope) |
| **Target Milestone** | `v0.3.0-alpha` |

---

## 1. Problem Statement & Motivation

Katlux uses a decoupled preset architecture: shared headless logic composables and global wrappers (`K*.logic.ts`, `K*.global.vue`) coordinate state, while visual presets (`presets/default/...` or custom presets such as `@katlux/preset-modern` and consumer-authored presets) own the template markup, wrapper nesting, fragments, class names, and `<Teleport>` usage.

During `BUG-084` investigation in `KCombobox`, `KDropdown`, and `KContextMenu`, inspecting DOM nodes directly across component/preset boundaries (`HTMLElement` type/instance checks, `document.getElementById`, `querySelector`, `.closest(...)`, `document.activeElement`, or assuming child components expose DOM elements or single-root `$el`) proved fragile:

- Custom presets are not guaranteed to keep default CSS classes, HTML tag structures, single root nodes (non-fragment `$el`), or custom DOM `defineExpose` properties.
- Cross-component coordination (such as focus restoration, dismissal reason, or item interaction) is safer and simpler when driven by Vue props, events, reactive signals, or explicit component method contracts instead of querying or storing `HTMLElement` references.

---

## 2. Audit Scope

Scan all component, directive, and composable source files across `@katlux/toolkit` and `@katlux/preset-modern` for direct DOM element dependencies:

1. **`HTMLElement` / `Element` / `Node` References**:
   - Props, composable parameters, refs, `defineExpose` members, and `instanceof HTMLElement` checks in `*.logic.ts`, `*.global.vue`, and preset `.vue` files.
2. **DOM Queries Across Preset / Component Boundaries**:
   - Calls to `document.querySelector*`, `document.getElementById`, element `.querySelector*`, and `.closest(...)` that assume specific selectors, attributes, or wrapper hierarchy from the default preset.
3. **Implicit `$el` / Single-Root Assumptions**:
   - Template refs accessing child component `.$el` directly when a custom preset could use multiple root nodes (fragments), wrap elements differently, or use `<Teleport>`.

Classify every finding into one of two categories:
- **Unnecessary DOM coupling**: Can be replaced with Vue state/props/events, slots, or component method contracts (e.g., `defineExpose({ focus })`) without touching HTML elements.
- **Unavoidable browser boundary**: Genuinely requires a DOM node (e.g., `getBoundingClientRect()` overlay positioning, scroll/resize observers, or `clickOutside` hit-testing), where any preset contract must be explicitly documented and guarded for custom markup, fragments, and `<Teleport>`.

---

## 3. Required Remediation

1. **Produce Audit Inventory**:
   - Document every component/directive holding or querying `HTMLElement` references along with its classification and target design.
2. **Eliminate Unnecessary `HTMLElement` Coupling**:
   - Refactor cross-component and preset-dependent DOM lookups/refs to use Vue reactive state, emitted events, scoped slots, or explicit component contracts (`ComponentPublicInstance` / `defineExpose` methods).
3. **Harden Unavoidable DOM Boundaries**:
   - For features that inherently need layout geometry or native DOM events, ensure presets have a minimal, documented integration contract and fail gracefully when custom presets alter DOM structure, omit optional refs, or render fragments/teleports.
4. **Verify Custom Preset Compatibility**:
   - Add automated tests mounting affected components with minimal alternative/custom preset implementations (using different tags, wrapper nesting, and class names) to prove behavior does not depend on default HTML structure.

---

## 4. Acceptance Criteria

- [x] Complete inventory of `HTMLElement`, `querySelector*`, `getElementById`, `.closest()`, and `.$el` usages across `@katlux/toolkit` and `@katlux/preset-modern` components/directives is documented in this task.
- [x] All unnecessary `HTMLElement` references and cross-boundary DOM queries are replaced with preset-agnostic Vue mechanisms (state/props/events/component exposes).
- [x] Any remaining geometry/event DOM contracts are explicitly documented, guarded for missing/teleported/multi-root elements, and resilient to custom preset markup.
- [x] Unit/mount tests validate core functionality against custom-preset markup variants without default CSS classes or DOM assumptions.
- [x] Targeted `npm run ai:test` suites and `npm run ai:check` pass with zero regressions.

---

## 5. Complete Audit Inventory & Classification

### 5A. Unnecessary DOM Coupling (Refactored)

| File / Component | Previous Coupling | Classification & Resolution |
| :--- | :--- | :--- |
| `KCombobox.logic.ts`, `KCombobox.vue`, `KCombobox.global.vue`, `KComboboxList.vue` | `<KGrid ref="triggerRef">` relied on single-root `.$el.focus()`; `KCombobox.logic.ts` inspected `e.target as HTMLElement` (`tagName === 'INPUT'`); `KComboboxList.vue` queried `contentRef.value?.querySelector('input')` and cast `e.target as HTMLElement` in `onScroll`. | Moved `triggerRef` onto native trigger element, exposed `focus()` on `KCombobox` & `KTextbox`, passed `fromSearchInput` flag to `onKeyDown(e, true)` (zero `HTMLElement` in `KCombobox.logic.ts`), focused `searchInputRef` via `focusTarget()`, and used `listRef.value` in `onScroll`. |
| `KMaskTextbox.vue` (default & modern) & `KMaskTextbox.logic.ts` | Preset `.vue` files listened to `@beforeinput="handleBeforeInput"` on `<KTextbox>` and cast `event.target as HTMLInputElement` (`selectionStart`/`value`) to validate `DD`/`MM`/`HH`/`mm`/`ss`. | Moved `DD`/`MM`/`HH`/`mm`/`ss` segment validation into `KMaskTextbox.logic.ts` (`getMaskPatternDef` & `applyMask`) and deleted `handleBeforeInput` / `@beforeinput` / `HTMLInputElement` from both `KMaskTextbox.vue` presets. |
| `KSlider.vue` & `KRangeSlider.vue` (default & modern) | Used `(event.target as HTMLInputElement).value` in `@input` handlers and `event.currentTarget as HTMLElement` + `getBoundingClientRect()` in `handleTrackClick`. | Replaced with reactive `v-model.number` computed bindings (`sliderValue`, `minInputValue`, `maxInputValue`), removing `handleTrackClick`, `HTMLElement`, and `HTMLInputElement` from all 4 slider preset files. |
| `KCalendarMonth.logic.ts`, `.global.vue`, & `KCalendarMonth.vue` | `(e.currentTarget as HTMLElement)?.parentElement?.querySelector('[data-day=...]')` in `.logic.ts` broke when days were wrapped in `<td>` or nested cells. | Removed all DOM queries/refs from `KCalendarMonth.logic.ts` in favor of pure reactive `focusedDay` + `focusRequestId` state; `KCalendarMonth.vue` watches `focusRequestId` and focuses its own `dayRefs` map. |
| `KTree.vue` & `KTreeNodeItem.vue` | `KTree.vue` queried `root.querySelector<HTMLElement>('.tree-node[data-node-id="..."]')` across `KTreeNodeItem` boundaries. | Added reactive `focusRequestId` prop to `KTreeNodeItem.vue` (which focuses its own `nodeRef` when `isFocused` is true) and `virtualNodeRefs` map for virtual-scroll mode, removing `treeRootRef` and `querySelector` from `KTree.vue`. |
| `KGanttTimeline.vue` & `KGantt.vue` | `KGantt.vue` inspected `e.target.closest('.gantt-bar')` and `.closest('[data-field="ganttTimeline"]')` for panning, passed `wrapperEl: HTMLElement` in `@task-dragstart`, and attached a capture-phase DOM click listener checking `draggedEl.contains(target)`. | `KGanttTimeline.vue` now emits `@timeline-panstart`, passes numeric `wrapperWidth` in `@task-dragstart`, and passes `$event` in `@task-click` so `KGantt.vue` suppresses post-drag clicks via reactive `wasDragging` + `draggedTaskIdForClick` state without DOM queries or capture listeners. |
| `KDropdown.logic.ts` & `KContextMenu.logic.ts` | Looked up `document.querySelector('.modal-portal')` and fell back to unmounted `#${modalId}` when omitted. | Replaced with shared `resolveModalTeleportTarget()` (`utils/dom.ts`), verifying `document.getElementById(resolvedId)` and falling back cleanly to `'body'`. |
| `KContextMenu.logic.ts`, `.global.vue`, & `KContextMenu.vue` | Used `document.activeElement instanceof HTMLElement` and `internalMenuRef.value.contains(activeEl)` to guess whether dismissal was intentional vs `clickoutside`, and required `registerSourceRef`. | Separated `closeMenu()` from `clickoutside()` in `KContextMenu.logic.ts` using reactive `focusRequestId` to restore focus only on intentional menu dismissal, and exposed `onContextMenu` in `templateProps`. |
| `KDropdown.logic.ts` & `KTooltip.logic.ts` | `(props.anchorEl as any).$el \|\| props.anchorEl` assumed single-root child components; `KTooltip` required `registerWrapperRef`. | Resolved via fragment-aware `resolveElement()` / `resolveElements()`, with `event?.currentTarget` fallback in `KTooltip.showTooltip(event)`. |

### 5B. Unavoidable Browser Boundaries (Guarded & Documented)

| File / Component | Browser Boundary | Guards & Preset Contract |
| :--- | :--- | :--- |
| `directives/clickOutside.ts` | Native document pointer listener, `Node.contains()`, `composedPath()`, `querySelectorAll` for string `extraInside`. | `extraInside` now unwraps `Ref`, `ComponentPublicInstance`, and multi-root fragments via `resolveElements()`; guarded `typeof document !== 'undefined'`. |
| `KDropdown` / `KTooltip` / `KContextMenu` | `getBoundingClientRect()` overlay positioning, `window` scroll/resize listeners, `ResizeObserver`, internal menu item keyboard nav. | All target lookups resolve through `resolveElement()` with SSR/null guards; `KContextMenu` menu queries stay scoped inside `internalMenuRef`. |
| `KModal.vue` | Native `HTMLDialogElement.showModal()` / `.close()` and `:id="modalId"` teleport host. | Documented `:id="modalId"` contract in `.agents/skills/katlux-presets/SKILL.md`; missing host degrades safely to `'body'`. |
| `KTabs.vue` | `ResizeObserver` on `scrollAreaRef`, internal `.k-tab-btn` scrolling & arrow focus. | Scoped to preset's own buttons with null checks. |
| `useVirtualScroll.ts` & `keyboardNavHelpers.ts` | `ResizeObserver`, `scrollTop`/`scrollTo`, `thead`/`tbody tr, [role="row"]` height measurement. | Resolves `containerRef` via `resolveElement()` while preserving numeric defaults and plain DOM test mocks. |
| `useKatluxForm.ts` | `focusFirstInvalid` document lookup by `[name]`, `#id`, or `[data-field]`. | Escapes selector with `CSS.escape` guard and focuses via `focusTarget()` (handles `div` wrappers around `[role="combobox"]` / inputs). |
| `KCheckbox.vue` (default & modern) | Native `<input>.indeterminate` DOM property. | Intrinsic `<input>` DOM property with template ref null guard. |
| `KCalendarWeek.vue`, `KDatePicker.vue`, `KDateTimePicker.vue`, `KHourPicker.vue`, `toastPlugin.client.ts`, `PresetResolver.ts` | Scroll sync (`scrollTop`), trigger `activatorRef` passed as `anchorEl`, `#katlux-toast-portal`, and cookie fallback. | Inherent platform APIs / documented `anchorEl` composition; guarded SSR/missing targets. |

---

## 6. Verification & Shared Helpers

- **Shared Utilities**: `packages/katlux-toolkit/src/runtime/utils/dom.ts` (`resolveElements`, `resolveElement`, `focusTarget`, `resolveModalTeleportTarget`).
- **Documentation**: Updated `.agents/skills/katlux-presets/SKILL.md` (`Preset DOM & Component Integration Contracts`).
- **Custom-Preset Safety Tests**: `tests/toolkit/DEBT-046-custom-preset-safety.test.ts`.


