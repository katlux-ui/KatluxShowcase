# DEBT-046: Audit & Refactor `HTMLElement` Reference and DOM Query Usage for Custom Preset Safety

| Metadata | Details |
| :--- | :--- |
| **Status** | `[ ] TODO` |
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

- [ ] Complete inventory of `HTMLElement`, `querySelector*`, `getElementById`, `.closest()`, and `.$el` usages across `@katlux/toolkit` and `@katlux/preset-modern` components/directives is documented in this task.
- [ ] All unnecessary `HTMLElement` references and cross-boundary DOM queries are replaced with preset-agnostic Vue mechanisms (state/props/events/component exposes).
- [ ] Any remaining geometry/event DOM contracts are explicitly documented, guarded for missing/teleported/multi-root elements, and resilient to custom preset markup.
- [ ] Unit/mount tests validate core functionality against custom-preset markup variants without default CSS classes or DOM assumptions.
- [ ] Targeted `npm run ai:test` suites and `npm run ai:check` pass with zero regressions.

