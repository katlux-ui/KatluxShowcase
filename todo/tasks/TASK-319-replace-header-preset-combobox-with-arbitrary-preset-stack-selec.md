# [TASK-319] Replace Header Preset Combobox with Arbitrary Preset Stack Selector Modal

- **Status**: `[ ] TODO`
- **Priority**: `P2 (Medium)`
- **Component / Package**: `apps/showcase` (`apps/showcase/components/AppHeader.vue`)
- **Type**: `Feature`
- **Assignee**: Unassigned
- **Created At**: 2027-01-01T21:50:10.169Z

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

## 3. Acceptance Criteria

- [ ] Replace the `KCombobox.preset-combobox` in `apps/showcase/components/AppHeader.vue` with a trigger button that opens a preset stack selector modal.
- [ ] The modal lists all available presets from `appConfig.katluxToolkit.presetList` / registered presets and allows selecting and adding presets to the active preset stack in any combination.
- [ ] Users can reorder or remove presets in the active stack (with a clear active order / cascade preview) and apply or reset the selection.
- [ ] Applying the stack updates `activePresetState`, `appConfig.katluxToolkit.activePreset`, `PresetResolver`, and the `katlux-active-preset` cookie consistently with existing persistence behavior.
- [ ] Supports accessible modal open/close controls (button aria-label, keyboard/close affordance) and responsive layout on desktop and mobile.
- [ ] Add or update unit/component tests covering custom preset stack selection, ordering, removal, and persistence.
