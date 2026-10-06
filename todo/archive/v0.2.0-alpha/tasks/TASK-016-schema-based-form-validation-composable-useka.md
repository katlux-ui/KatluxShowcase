# [TASK-016] Schema-Based Form Validation Composable (`useKatluxForm`) with Zod & Standard Schema Support
- **Status**: `[x] COMPLETED`
- **Priority**: `P1 (High)`
- **Completed Date**: 2026-09-21
- **Target Milestone**: `v0.2.0-alpha`
- **Component / Package**: `@katlux/toolkit` / Form Validation
- **Assignee**: AI Agent
- **Description**:
  While Katlux inputs natively support clean, preset-styled validation via `:validation="state"` (e.g. `'error'`, `'warning'`, `'success'`) and `:validationText="msg"`, enterprise forms in large-scale applications are dominated by schema libraries. Manually tracking field dirtiness, validation states, and error message strings across dozens of inputs creates massive boilerplate.

  Provide a dedicated helper composable, `useKatluxForm()`, that integrates schema validation libraries (such as Zod, Valibot, or Standard Schema compliant validators) and automatically binds validation states, reactive values, and event listeners to Katlux form components (`KTextbox`, `KTextarea`, `KCombobox`, `KCheckbox`, `KRadiobox`, `KDatePicker`, etc.).

  - **Automatic Prop Binding**: Helper method (e.g. `register('fieldName')`) returning a binding contract `{ modelValue, 'onUpdate:modelValue', validation, validationText, onBlur }` that cleanly spreads onto or binds to any Katlux input.
  - **Schema Interoperability**: Support Zod and Standard Schema (`@standard-schema/spec`) specs to ensure compatibility across Zod, Valibot, ArkType, and Yup without lock-in.
  - **Granular Trigger Strategy**: Support `'onBlur'`, `'onChange'`, and `'onSubmit'` validation modes so developers can configure when error highlights appear.
  - **Form State Management**: Exposes `values`, `errors`, `isValid`, `isSubmitting`, `isDirty`, `touched`, `reset()`, and `handleSubmit(onValid, onInvalid)`.
- **Acceptance Criteria**:
  - [x] Implement `useKatluxForm<TSchema>` composable in `@katlux/toolkit` with full TypeScript inference derived from the schema type.
  - [x] Implement input registration helper (`register(fieldName)`) returning pre-bound `modelValue`, `validation`, and `validationText`.
  - [x] Map schema validation issues (path, message) directly into Katlux visual validation props (`validation="error"`, `validationText="message"`).
  - [x] Support nested field paths using dot notation (e.g. `register('billing.address.zipCode')`).
  - [x] Implement `handleSubmit(onValid, onInvalid)` lifecycle handling asynchronous submission, pending state, and automatic focusing of the first invalid field.
  - [x] Provide lightweight peer/adapter integration for Zod / Standard Schema with zero forced heavy dependencies.
  - [x] Comprehensive unit tests verifying validation trigger timing, error clearing on edit, and form reset.
  - [x] Add showcase documentation and enterprise form recipe with live interactive example.
- **Verification**:
  - Test command: `npm run test:unit`
  - Unit test: `packages/katlux-toolkit/src/runtime/composables/useKatluxForm.spec.ts`
  - Showcase recipe page: `/components/form` or `/components/textbox`
