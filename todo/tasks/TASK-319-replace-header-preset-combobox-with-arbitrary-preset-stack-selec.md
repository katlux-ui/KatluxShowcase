# [TASK-319] Replace Header Preset Combobox with Arbitrary Preset Stack Selector Modal

- **Status**: `[x] CLOSED`
- **Priority**: `P2 (Medium)`
- **Component / Package**: `apps/showcase` (`apps/showcase/components/AppHeader.vue`)
- **Type**: `Feature`
- **Assignee**: Unassigned
- **Created At**: 2027-01-01T21:50:10.169Z
- **Updated**: 2027-01-01
- **Closed At**: 2027-01-01T22:10:26.389Z

---

## 1. Objective

The header preset selector in `apps/showcase/components/AppHeader.vue` currently uses a `KCombobox` bound to a predefined `presetList` of fixed single or paired preset options (`TPresetOption`). Because Katlux supports composing multiple presets into an ordered preset stack (`string[]`), users cannot select or combine arbitrary presets from the header.

---

## 2. Scope & Requirements

- Replace `KCombobox.preset-combobox` in `apps/showcase/components/AppHeader.vue` with a button that opens a `KModal` (or dedicated preset stack modal component under `apps/showcase/components/`).
- Allow users to browse available presets and build an arbitrary ordered preset stack (`string[]`) by adding, removing, and reordering presets.
- Persist and synchronize the selected preset stack with `activePresetState`, `appConfig.katluxToolkit.activePreset`, `usePresetResolver()`, and the `katlux-active-preset` cookie.
- Remove the limitation requiring `activePreset` to match a predefined `TPresetOption` entry from `presetList`.

---

## 3. Notes

Replaced KCombobox.preset-combobox in AppHeader.vue with a trigger button and new PresetStackModal.vue component supporting arbitrary ordered preset stacks, add/remove/reorder/reset, cascade preview, responsive layout, accessible controls, and full persistence syncing with activePresetState, appConfig.katluxToolkit.activePreset, usePresetResolver(), and katlux-active-preset cookie. Added Vitest unit/component tests in tests/components/preset-stack-selector.test.ts (3/3 passing).

---

## 4. Acceptance Criteria

- [x] Replace the `KCombobox.preset-combobox` in `apps/showcase/components/AppHeader.vue` with a trigger button that opens a preset stack selector modal.
- [x] The modal lists all available presets from `appConfig.katluxToolkit.presetList` / registered presets and allows selecting and adding presets to the active preset stack in any combination.
- [x] Users can reorder or remove presets in the active stack (with a clear active order / cascade preview) and apply or reset the selection.
- [x] Applying the stack updates `activePresetState`, `appConfig.katluxToolkit.activePreset`, `PresetResolver`, and the `katlux-active-preset` cookie consistently with existing persistence behavior.
- [x] Supports accessible modal open/close controls (button aria-label, keyboard/close affordance) and responsive layout on desktop and mobile.
- [x] Add or update unit/component tests covering custom preset stack selection, ordering, removal, and persistence.
