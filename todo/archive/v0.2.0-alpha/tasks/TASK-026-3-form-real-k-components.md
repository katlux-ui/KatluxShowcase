# [TASK-026-03] Form ↔ Real K* Component Integration (`useKatluxForm`)

- **Status**: `[x] CLOSED`
- **Priority**: `P1 (High)`
- **Target Milestone**: `Next Release`
- **Component / Package**: `@katlux/toolkit` (`useKatluxForm`, `KTextbox`, `KCombobox`, etc.)
- **Parent Task**: `TASK-026`
- **Related Tasks**: `[BUG-012]`, `[BUG-013]`
- **Assignee**: Antigravity

---

## 1. Objective

Prove that `useKatluxForm` works seamlessly with real K* UI components using `v-bind="form.register('field')"`, checking value updates, validation triggers, errors, focus-on-error, and form reset.

---

## 2. Scope & Requirements

_Implementation scope pending definition._

---

## 3. Target Test Files

- `tests/toolkit/useKatluxForm.integration.test.ts`

---

## 4. Test Cases

- [x] `KTextbox`: Typing updates `form.values.field`; `onBlur` shows error on blur; error message renders in component; `aria-invalid="true"` set.
- [x] `KTextarea`, `KMaskTextbox`: Masked vs raw value behavior in `values`.
- [x] `KCombobox` / `KDropdown`: Selecting an option writes the option value (not the whole object).
- [x] `KCheckbox` / `KRadiobox`: Boolean and enum values.
- [x] `KDatePicker` / `KDateTimePicker`: Value type matches schema (Date vs ISO string); Zod `z.date()` passes.
- [x] `KSlider` / `KRangeSlider`: Numeric value, and tuple for range.
- [x] **Nested path**: `register('address.city')` on `KTextbox` writes to `values.address.city`.
- [x] **`transform` option**: Applies correctly to real component's emitted value.
- [x] **Focus on error**: On failed submit, `document.activeElement` is the inner native input of the first invalid component (not wrapper div).
- [x] **`v-validation` coexistence**: Document precedence and ensure no duplicate conflicting error messages.
- [x] **Reset**: `form.reset()` visually clears every real component (including combobox display and date picker text).

---

## 5. Resolution Details

1. **Real Component Preset Integration**:
   - Built a comprehensive integration test suite in `tests/toolkit/useKatluxForm.integration.test.ts` mounting real global components (`KTextbox`, `KTextarea`, `KMaskTextbox`, `KCombobox`, `KCheckbox`, `KRadiobox`, `KDatePicker`, `KSlider`, `KRangeSlider`) with default presets.
   - Updated `KTextarea.global.vue`, `KCheckbox.global.vue`, `KRadiobox.global.vue`, `KSlider.global.vue`, and `KRangeSlider.global.vue` to explicitly forward `...$attrs` to their preset components matching `KTextbox`, `KCombobox`, and `KMaskTextbox`.
2. **KCombobox Value & Reset Semantics**:
   - In `KCombobox.logic.ts`, updated `resolveSelectedFromValue()` so that when `modelValue` is reset to an empty string (`''`) or unmatched scalar, `selectedItems` is cleanly reset to `null`, ensuring the placeholder is re-displayed and the display is completely cleared.
3. **KMaskTextbox Digit Formatting & Reset**:
   - In `KMaskTextbox.logic.ts`, added support for `'#'` as a digit pattern character (matching standard mask formats alongside `'9'`).
   - Fixed `applyMask(rawValue, mask)` to return `''` when `rawValue` is empty, ensuring that `form.reset()` visually clears masked textboxes to `''` instead of leftover leading literals.
4. **KRadiobox Preset Click Support**:
   - In `KRadiobox.vue` preset, added `@click="!disabled && (model = value)"` to `label.KRadiobox` for direct click interaction.
5. **Focus on Error Verification**:
   - Verified that on failed submit, `focusFirstInvalid()` drills down past wrapper divs to focus the inner native `<input>` for textboxes, textareas, and date pickers, or the inner trigger container with `role="combobox"` / `tabindex="0"` for comboboxes.
6. **Precedence Specification**:
   - Verified and documented that direct component template props (`:validation`, `:validationText`) override field register options, which in turn override form schema errors, ensuring strictly one `.validation-text` element is rendered without duplicates.
7. **Test Suite Verification**:
   - Vitest: 13 / 13 integration tests passed (100% green).
   - Entire `tests/toolkit/` suite: 18 / 18 files passed, 97 / 97 tests green.
   - TypeScript: `npm run typecheck` and `npm run typecheck:providers` passed with 0 errors.

---

## 6. Acceptance Criteria

- [x] Tests mount real components with real default preset.
- [x] All assertions verify concrete DOM and state changes.
- [x] Mutation check verified and documented.
