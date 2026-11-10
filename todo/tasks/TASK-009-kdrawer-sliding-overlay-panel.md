# [TASK-009] KDrawer Sliding Overlay Panel Component

- **Status**: `[ ] TODO`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `v0.3.0-alpha`
- **Component / Package**: `@katlux/toolkit` (`components/KDrawer/**`)
- **Related Files**:
  - `packages/katlux-toolkit/components/KDrawer/KDrawer.global.vue`
  - `packages/katlux-toolkit/components/KDrawer/KDrawer.default.vue`
  - `packages/katlux-toolkit/components/KDrawer/KDrawer.types.ts`
  - `apps/showcase/pages/components/drawer.vue`
  - `.agents/skills/katlux-components/components/KDrawer.md`
- **Blocks**: `[TASK-008] Preset Visual Playground & Live Token Export`
- **Assignee**: Unassigned

---

## 1. Description
Design and build a versatile slide-out drawer (off-canvas) component (`KDrawer`) that slides smoothly onto the screen from any edge (defaulting to the right). When open, a darkened backdrop overlay covers the viewport to focus user attention on the drawer panel.

This component is a fundamental UI overlay primitive required for high-density tools, inspector panels, filters, side navigation, and the visual preset customizer ([TASK-008](TASK-008-preset-visual-playground.md)).

> [!IMPORTANT]
> **Preset Scope**:
> Implemented exclusively for the **`default` preset** (`KDrawer.default.vue`) for now. No `modern` preset implementation is required initially. Custom external presets can override `KDrawer` in their own preset directories (`presets/<name>/components/KDrawer/KDrawer.vue`) if custom design or alternative animation mechanics are desired.

---

## 2. Architecture & Requirements

### 2.1. Placements & Dimensions
- **Placement**: Supports `'right'` (default), `'left'`, `'top'`, and `'bottom'`.
- **Dimensions**: Configurable `width` (for left/right drawers, e.g. `width="480px"` or `size="md" | "lg" | "full"`) and `height` (for top/bottom drawers). Automatically adapts to `100vw` on mobile screen breakpoints.

### 2.2. Overlay & Dismissal Behavior
- **Backdrop Overlay**: Renders a fixed backdrop covering the entire viewport with customizable transition/opacity.
- **Dismissal Options**:
  - Backdrop click (`closeOnClickOverlay: boolean`, default `true`).
  - Escape key press (`closeOnEscape: boolean`, default `true`).
  - Header close icon button (`showClose: boolean`, default `true`).
- **Body Scroll Lock**: Disables scrolling on document body while the drawer is active.
- **Focus Management & Accessibility**: Teleports to `body`, sets `role="dialog"`, `aria-modal="true"`, and traps tab focus inside the drawer while open.

### 2.3. Slots & Structure
- `#header`: Custom header content, title, and auxiliary controls.
- `#default`: Main scrollable drawer content body.
- `#footer`: Action buttons (e.g. Save, Cancel, Reset, Export).
- `#close-icon`: Custom close trigger slot.

### 2.4. Preset & Theming Integration
- Follows Katlux preset delegation architecture via `usePresetComponent('KDrawer')`.
- Implements `default` preset design (`KDrawer.default.vue`).
- Exposes semantic CSS custom properties:
  - `--drawer-bg`: Background surface color.
  - `--drawer-overlay-bg`: Backdrop color and opacity (e.g. `rgba(0, 0, 0, 0.45)`).
  - `--drawer-header-border`: Header divider border color.
  - `--drawer-footer-border`: Footer divider border color.
  - `--drawer-shadow`: Elevation box shadow for the sliding panel.
  - `--drawer-padding`: Inner body padding.

---

## 3. Acceptance Criteria
- [ ] `KDrawer` component implemented with global wrapper (`.global.vue`) and `default` preset delegate (`.default.vue`).
- [ ] Two-way `v-model` (boolean) visibility control.
- [ ] Smooth slide-in and slide-out transitions matching placement (`right`, `left`, `top`, `bottom`).
- [ ] Viewport backdrop overlay with click-to-dismiss and body scroll lock.
- [ ] Keyboard dismissal on `Escape` and focus trap management.
- [ ] Header, body, and footer slots with configurable title and close button.
- [ ] Design token variables defined and registered across presets.
- [ ] Showcase documentation and interactive demo page at `/components/drawer`.
- [ ] Unit tests covering mount, visibility toggle, placement classes, event emissions (`update:modelValue`, `open`, `close`), and backdrop clicks.

---

## 4. Verification
- Showcase page: `http://localhost:3000/components/drawer`
- Unit tests: `packages/katlux-toolkit/tests/components/KDrawer/`
