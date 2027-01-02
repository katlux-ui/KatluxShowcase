# [TASK-323] Adopt Vue 3.3+ generic v-model typing (strictTemplates support) across Katlux components

- **Status**: `[ ] TODO`
- **Priority**: `P2 (Medium)`
- **Component / Package**: `@katlux/toolkit` (`packages/katlux-toolkit/src/runtime/components/**`, `packages/katlux-toolkit/types.ts`)
- **Type**: `Architecture`
- **Assignee**: Unassigned
- **Created At**: 2027-01-02T10:31:49.271Z

---

## 1. Objective

Polymorphic v-model components in `@katlux/toolkit` (such as `KCombobox`, `KTree`, `KTreePicker`, `KCheckbox`, `KDatePicker`, `KDateTimePicker`, `KRadiobox`, `KCompositeInput`, `KTextbox`) currently use non-generic union prop definitions (`defineProps(*DefaultProps)`) and emit `update:modelValue` as `unknown` or a wide union. While this works under default `vue-tsc`, projects enabling `vueCompilerOptions: { strictTemplates: true }` fail with `TS2322` when binding narrowed types (e.g. `'low' | 'medium' | 'high'`, `string`, `number | null`, or typed object interfaces) via `v-model`. Adopting Vue 3.3+ generic SFCs (`<script setup lang="ts" generic="T = ...">`) brings Katlux components up to modern Vue 3 TypeScript best practices across the entire toolkit.

---

## 2. Scope & Requirements

- Verify how `nuxt-module-build` / `vue-tsc` emits `.global.d.vue.ts` for `<script setup lang="ts" generic="T = ...">` components with `withDefaults(defineProps<...>(), ...)` (and ensure runtime prop validation/defaults remain backward-compatible).
- Upgrade polymorphic selection components first: `KCombobox`, `KTree`, `KTreePicker` (and `selectedNode` on `KTree`).
- Audit and upgrade remaining polymorphic `v-model` components (`KCheckbox`, `KRadiobox`, `KDatePicker`, `KDateTimePicker`, `KCompositeInput`, `KTextbox`, and any block components exposing polymorphic `v-model`).
- Add an automated `vue-tsc` type-checking test with `vueCompilerOptions: { strictTemplates: true }` covering narrowed unions, primitives, nullable values, typed objects, and arrays, plus negative type-error assertions.
- Sync MCP manifests, `.agents/skills/`, and showcase documentation if any public type signatures change.

---

## 3. Acceptance Criteria

- [ ] Polymorphic selection components (KCombobox, KTree, KTreePicker) use Vue 3.3+ generic <script setup lang="ts" generic="T = ..."> with strongly typed modelValue and update:modelValue emits.
- [ ] Remaining polymorphic v-model input components (KCheckbox, KRadiobox, KDatePicker, KDateTimePicker, KCompositeInput, KTextbox) are audited and upgraded to generic or narrow discriminated model typing where applicable.
- [ ] Built package declarations (dist/runtime/components/**/*.global.d.vue.ts) emit valid generic component signatures via nuxt-module-build without collapsing defaults to null or widening emits to unknown.
- [ ] Automated vue-tsc integration test with vueCompilerOptions.strictTemplates = true passes for v-model bindings using narrowed string literal unions, primitives, nullable types, objects, and arrays.
- [ ] Existing unit tests, typechecks (npm run ai:check), and MCP/skills documentation stay green and synced.
