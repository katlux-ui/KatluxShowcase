# [DEBT-030] Comprehensive Component & Provider Testing Suite: Scaffold Missing Isolated Unit Tests Across All K* Components

- **Status**: `[x] CLOSED`
- **Priority**: `P2 (Medium / High Quality & Coverage)`
- **Target Milestone**: `v0.4.0-alpha`
- **Component / Package**: `@katlux/toolkit`, `@katlux/providers`, `tests/toolkit`
- **Related Files**: `packages/katlux-toolkit/src/runtime/components/**`, `packages/katlux-providers/services/**`, `tests/toolkit/**`
- **Assignee**: Unassigned

---

## Description

An audit of the codebase test coverage revealed that out of 37 `@katlux/toolkit` UI components, approximately 28 lack isolated unit tests in `tests/toolkit/`. 

While some high-level user workflows are exercised via Playwright BDD specs, changes to component props, slots, emitted event contracts, keyboard accessibility, or fallback states can regress without detection in fast local Vitest runs. Furthermore, providers require thorough unit tests for edge cases like offline states, abort signals, and cache TTL expiration.

Untested components include:
- **Form Controls**: `KAlert`, `KButton`, `KCheckbox`, `KCombobox`, `KCompositeInput`, `KMaskTextbox`, `KRadiobox`, `KRangeSlider`, `KSlider`, `KTextarea`, `KTextbox`
- **Overlays & Dialogs**: `KContextMenu`, `KDropdown`, `KModal`, `KToast`, `KToastContainer`, `KTooltip`
- **Containers & Navigation**: `KAccordion`, `KGrid`, `KMultiTabs`, `KPanel`, `KTabs`
- **Feedback & Utilities**: `KBulkActions`, `KCalendar`, `KDateTimePicker`, `KHourPicker`, `KHourSelect`, `KIcon`, `KLoader`

---

## Acceptance Criteria

1. **Automated Component Test Coverage Audit Script**:
   - Provide `scripts/audit-test-coverage.mjs` that inspects `packages/katlux-toolkit/src/runtime/components/` and outputs coverage metrics comparing components against existing test specs in `tests/toolkit/`.
2. **Standardized Component Unit Test Contract**:
   - Scaffold isolated Vitest specs for each missing component using `@vue/test-utils` covering:
     - Default prop mounting with zero console warnings.
     - Prop variations (`disabled`, `loading`, `size`, `type`, `showClear`, `multiSelect`).
     - Named and scoped slots (`#default`, `#header`, `#footer`, `#item`).
     - Emitted events (`@update:modelValue`, `@click`, `@change`, `@select`).
     - Keyboard navigation (`Enter`, `Space`, `Escape`, Arrow navigation) and WAI-ARIA roles (`role="dialog"`, `role="combobox"`, `role="tablist"`).
3. **Provider Edge & Failure Recovery Tests**:
   - Add unit tests for `CAPIFlatServerDataProvider` and `CAPITreeServerDataProvider` verifying behavior under 401/404/500 HTTP responses, request aborts via `AbortController`, and automated retries.
4. **Performance & CI Compatibility**:
   - All component unit tests must execute cleanly with `npm run ai:test` in under 15 seconds without leaking memory or throwing unhandled Vue warnings.
