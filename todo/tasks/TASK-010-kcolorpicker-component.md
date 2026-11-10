# [TASK-010] KColorPicker Component (Native Browser Wrapper & Swatches)

- **Status**: `[ ] TODO`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `v0.3.0-alpha`
- **Component / Package**: `@katlux/toolkit` (`components/KColorPicker/**`)
- **Related Files**:
  - `packages/katlux-toolkit/components/KColorPicker/KColorPicker.global.vue`
  - `packages/katlux-toolkit/components/KColorPicker/KColorPicker.default.vue`
  - `packages/katlux-toolkit/components/KColorPicker/KColorPicker.types.ts`
  - `apps/showcase/pages/components/colorpicker.vue`
  - `.agents/skills/katlux-components/components/KColorPicker.md`
- **Blocks**: `[TASK-008] Preset Visual Playground & Live Token Export`
- **Assignee**: Unassigned

---

## 1. Description
Build a lightweight, accessible `KColorPicker` component in the Katlux Toolkit. Instead of designing a heavy, custom canvas spectrum wheel from scratch, `KColorPicker` wraps the browser's native `<input type="color">` engine and combines it with a styled color swatch trigger, direct HEX text editing (`KMaskTextbox`), and quick-pick curated palette swatches.

> [!IMPORTANT]
> **Preset Scope**:
> Implemented exclusively for the **`default` preset** (`KColorPicker.default.vue`) for now. No `modern` preset implementation is required initially. Custom external presets can override `KColorPicker` in their own preset directories (`presets/<name>/components/KColorPicker/KColorPicker.vue`) if custom design or a full canvas spectrum engine is desired.

---

## 2. Architecture & Design

### 2.1. Native Browser Engine Integration
- Employs an invisible `<input type="color">` positioned within or programmatically triggered by the swatch button.
- Seamlessly leverages OS-level color pickers, eyedroppers, and color history without bloating bundle size.

### 2.2. Composite Control Layout
- **Preview Swatch Button**: A clickable square/circle with border radius showing current color fill.
- **HEX Input**: An inline `KMaskTextbox` masked to `#HHHHHH` (or uppercase `#******`) allowing users to type or paste hex codes directly.
- **Curated Swatches Bar (`swatches?: string[]`)**: An optional row of quick-select color dots/chips (e.g. Violet, Blue, Emerald, Amber, Rose, Slate, Monochrome) displayed below or beside the picker.
- **Clear / Reset Support**: Allows clearing back to default or transparent/undefined when `allowEmpty` is true.

### 2.3. Props & Events
- `v-model` / `modelValue: string` (e.g. `'#8b5cf6'`).
- `swatches?: string[]` (array of hex strings for quick selection).
- `showInput?: boolean` (default `true` - show/hide the inline hex text box).
- `showEyeDropper?: boolean` (default `true` - trigger native eyedropper if supported).
- `disabled?: boolean`, `readonly?: boolean`.
- `size?: 'sm' | 'md' | 'lg'`.
- Events: `update:modelValue(hex: string)`, `change(hex: string)`.

### 2.4. Styling Tokens
- `--colorpicker-swatch-size`: Dimension of the trigger swatch (default `32px`).
- `--colorpicker-border-radius`: Corner rounding of the swatch and container.
- `--colorpicker-border-color`: Border color around swatch.
- `--colorpicker-swatch-gap`: Gap between swatch, text input, and swatch bar.

---

## 3. Acceptance Criteria
- [ ] `KColorPicker` global wrapper (`.global.vue`) and `default` preset implementation (`.default.vue`).
- [ ] Two-way `v-model` binding for 7-character hex colors (`#rrggbb`).
- [ ] Swatch click opens the browser native color picker dialog.
- [ ] Direct hex text input with automatic uppercase `#` formatting.
- [ ] `swatches` prop supporting curated quick-pick color chips.
- [ ] Disabled and readonly prop states properly handled.
- [ ] Showcase documentation page at `/components/colorpicker`.
- [ ] Unit tests for value emission, swatch clicks, and input sync.

---

## 4. Verification
- Showcase page: `http://localhost:3000/components/colorpicker`
- Unit tests: `packages/katlux-toolkit/tests/components/KColorPicker/`

