# [TASK-008] Preset Visual Playground & Live Token Export

- **Status**: `[ ] TODO`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `v0.3.0-alpha`
- **Component / Package**: `@katlux/presets` & `@katlux/showcase`
- **Depends On**:
  - `[TASK-009] KDrawer Sliding Overlay Panel Component` ([TASK-009-kdrawer-sliding-overlay-panel.md](TASK-009-kdrawer-sliding-overlay-panel.md))
  - `[TASK-010] KColorPicker Component` ([TASK-010-kcolorpicker-component.md](TASK-010-kcolorpicker-component.md))
- **Assignee**: Unassigned

---

## 1. Description
Add an interactive, token-only preset visual designer to the showcase. The tool opens via a trigger button that slides out a dedicated drawer panel from the right edge of the screen, covered by a full-page overlay backdrop (using the `KDrawer` component from [TASK-009](TASK-009-kdrawer-sliding-overlay-panel.md)).

Inside this drawer, users can customize all Katlux design tokens in real time, see live components react immediately, and export or copy-paste the resulting SCSS/CSS variable definitions and TypeScript config to use directly as a custom preset in their projects.

> [!NOTE]
> **Token-Only Scope**: This phase is strictly focused on design tokens (colors, border radii, spacing, typography, surfaces). Creating or overriding `.vue` component templates in the playground is intentionally deferred to future iterations.
>
> **Preset Implementation Scope**: Prerequisites `KDrawer` and `KColorPicker` will be authored only for the **`default` preset** for now. Downstream developers can override them in their own custom presets as needed.

---

## 2. Token Input Controls & Value Modes

Tokens can be assigned either **primitive values** (raw hex colors, pixels, rem, numbers) or **referenced to other tokens** (token aliasing via `var(--...)`).

### 2.1. Dedicated Parameter Inputs
- **Curated Palette Swatches Bar**: A prominent top bar of 8–10 ready-to-use brand color swatches (e.g. Violet `#8b5cf6`, Blue `#2563eb`, Emerald `#10b981`, Amber `#f59e0b`, Rose `#e11d48`, Slate `#475569`, Dark Monochrome `#09090b`) to instantly switch the primary theme palette.
- **Color Pickers (`KColorPicker`)**: Wrapped native browser color picker with color preview swatch and direct HEX input for fine-tuning semantic and palette tokens (`--primary-500`, `--panel-bg-default`, `--font-color-primary`, etc.).
- **Number Selectors & Sliders (`KSlider`)**: For continuous numeric ranges like border radii (`--border-radius-sm`, `--border-radius-md`, `--border-radius-lg`), spacing scales, and typography sizes.
- **Token Reference Comboboxes (`KCombobox`)**: Autocomplete dropdown allowing any token to be bound to another existing token (e.g., setting `--input-border-focus` to `var(--primary-500)`).
- **Masked Textboxes (`KMaskTextbox`)**: Input fields with mask editing enabled where applicable (e.g. `#HHHHHH` hex color masks, numeric unit masks like `##px` or `#.##rem`) to enforce valid CSS property syntax.
- **Raw Textboxes (`KTextbox`)**: For font family lists, calc expressions, or complex shadow definitions.

---

## 3. Live Reactivity & Export / Import Workflow

### 3.1. Live Preview Reaction
- Changing any parameter in the drawer immediately updates the CSS custom properties on a reactive preview canvas (or scoped root container).
- Katlux showcase components (buttons, textboxes, comboboxes, panels, datatables, badges) reflect token changes live without requiring a page reload.

### 3.2. Export & Copy-Paste Mechanism
- **"Export SCSS"**: Generates a ready-to-use `assets/scss/css-variables.scss` file with the custom preset selector:
  ```scss
  [data-preset="my-custom-preset"] {
    --primary-500: #8b5cf6;
    --border-radius-md: 8px;
    --input-bg: var(--surface-100);
    /* ... */
  }
  ```
- **"Export app.config.ts"**: Generates the corresponding Katlux preset registration block:
  ```typescript
  export default defineAppConfig({
    katluxToolkit: {
      presetList: [
        { name: 'Default', value: 'default' },
        { name: 'My Custom Preset', value: 'my-custom-preset' },
      ],
      activePreset: 'my-custom-preset',
    },
  })
  ```
- **"Export JSON"**: Dumps key-value token maps for tooling or headless consumption.
- **"Copy to Clipboard" & "Download"**: One-click copy or file download for all generated assets.
- **"Import / Paste"**: Allows users to paste an existing SCSS or JSON preset block into the drawer to inspect, edit, and tweak previously exported presets.
- **"Reset to Default"**: Restores all tokens to the active base preset values.

---

## 4. Acceptance Criteria
- [ ] Depends on and integrates `KDrawer` ([TASK-009](TASK-009-kdrawer-sliding-overlay-panel.md)) and `KColorPicker` ([TASK-010](TASK-010-kcolorpicker-component.md)).
- [ ] Trigger button ("Customize Preset" / "Open Preset Playground") in showcase header/toolbar and `/presetting/styling/tokens` page.
- [ ] Curated quick-pick palette swatches bar for instant brand theme switching.
- [ ] Fine-grained color adjustments using `KColorPicker` with native browser color dialog + hex input.
- [ ] Token editor categorizes tokens into logical groups (Brand Colors, Surfaces/Backgrounds, Typography, Radii & Spacing, Shadows).
- [ ] Supports both primitive values and token references (`var(--...)`).
- [ ] Appropriate controls used per token type: `KColorPicker`, `KSlider`, `KCombobox` for token aliasing, `KMaskTextbox` for masked values (HEX, units), and `KTextbox`.
- [ ] Live preview updates in real time as parameters are adjusted.
- [ ] One-click export and copy-paste for SCSS (`css-variables.scss`), TypeScript (`app.config.ts`), and JSON.
- [ ] Import/paste capability to resume editing from existing token code.
- [ ] Reset button to revert changes to default preset values.

---

## 5. Verification
- Showcase page: `http://localhost:3000/presetting/styling/tokens`
- Visual inspection of right-sliding drawer, overlay, quick-pick swatches, color picker, live component updates, and code export output.
