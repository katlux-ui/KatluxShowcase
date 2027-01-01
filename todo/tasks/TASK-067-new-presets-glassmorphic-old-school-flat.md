# [TASK-067] New Presets Suite: Glassmorphic, Old-School, and Flat

- **Status**: `[~] IN PROGRESS`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `post-opensource`
- **Component / Package**: `@katlux/presets` (`packages/katlux-preset-*`), `apps/showcase`
- **Assignee**: Unassigned
- **Updated**: 2027-01-01

---

## 1. Objective

Currently, Katlux provides three presets:
- `default` (built into `@katlux/toolkit`)
- `modern` (`@katlux/preset-modern`)
- `dark` (`@katlux/preset-dark`)

To demonstrate the full versatility of the Katlux zero-fork cascading preset system and provide ready-to-use aesthetic choices for diverse application styles, three distinctly different presets need to be introduced:
1. **Glassmorphic (`glassmorphic`)**: Ultra-modern frosted glass aesthetic with backdrop blurring, subtle specular borders, translucent layers, and luminous accent glows.
2. **Old-School (`old-school`)**: 90s/Y2K retro desktop OS aesthetic with beveled 3D inset/outset borders, tactile depressed active buttons, square corners (`border-radius: 0`), and classic high-contrast title bars.
3. **Flat (`flat`)**: Clean, minimalist Flat Design 2.0 with zero drop-shadow elevation, crisp 1px borders, bold solid color blocks, and distraction-free typography.

---

## 2. Scope & Requirements

_Implementation scope pending definition._

---

## 3. Preset Design Specifications

### 2.1. Flat Preset (`@katlux/preset-flat`)
- **Aesthetic**: Minimalist, clean, high-contrast flat surfaces.
- **Core Design Tokens**:
  - **Shadows**: `--shadow-sm: none`, `--shadow-md: none`, `--shadow-lg: none` (completely flat; depth expressed exclusively through borders and contrasting surface fills).
  - **Borders**: Sharp 1px solid borders (`var(--border-color)`) with subtle, clean corner radii (`--border-radius: 4px` or `6px`).
  - **Surfaces**: Solid matte card/panel backgrounds (`#ffffff` light, `#121212` dark).
  - **Buttons & Controls**: Solid block colors without skeuomorphic gradients; tactile focus and hover states via flat color shifts.
- **Root Selector**: `[data-preset~="flat"]`

---

### 2.2. Glassmorphic Preset (`@katlux/preset-glassmorphic`)
- **Aesthetic**: Translucent, luminous frosted glass panels floating over dynamic or gradient backdrops.
- **Core Design Tokens**:
  - **Surfaces & Panels**: `background: rgba(255, 255, 255, 0.65)` (light) / `rgba(20, 24, 39, 0.7)` (dark).
  - **Backdrop Filters**: `backdrop-filter: blur(16px) saturate(180%)`, `-webkit-backdrop-filter: blur(16px) saturate(180%)`.
  - **Borders & Specular Highlights**: `border: 1px solid rgba(255, 255, 255, 0.25)` (light) / `1px solid rgba(255, 255, 255, 0.1)` (dark) mimicking light refraction.
  - **Shadows**: Soft, multi-layered diffusion shadows (`0 8px 32px 0 rgba(31, 38, 135, 0.15)`).
  - **Buttons & Modals**: Frosted glass buttons with iridescent hover glows; glass datatable headers and sticky action bars.
- **Root Selector**: `[data-preset~="glassmorphic"]`

---

### 2.3. Old-School Preset (`@katlux/preset-old-school`)
- **Aesthetic**: 90s/Y2K classic retro desktop computing interface (tactile, chunky, nostalgia-driven).
- **Core Design Tokens**:
  - **Surfaces**: Classic battleship gray (`#c0c0c0` / `#d4d0c8`).
  - **Beveled Borders**:
    - Outset (raised panels, unpressed buttons): `border-style: solid; border-width: 2px; border-color: #ffffff #808080 #808080 #ffffff;`
    - Inset (sunken textboxes, pressed buttons, wells): `border-style: solid; border-width: 2px; border-color: #808080 #ffffff #ffffff #808080;`
  - **Border Radii**: Strictly square `--border-radius: 0px` across buttons, inputs, panels, modals, and tabs.
  - **Headers**: High-contrast classic navy/teal gradient title bars (`linear-gradient(90deg, #000080, #1084d0)` with crisp white text).
  - **Tactile Button Press**: `:active` shifts content by `1px 1px` and flips border from outset to inset.
- **Root Selector**: `[data-preset~="old-school"]`

---

## 4. Implementation Rules & Best Practices

1. **Zero Component Forking Where Possible (Token-First Architecture)**:
   - Maximize token override efficiency in `assets/css-variables.scss`.
   - Only create custom `components/<Component>/<Component>.vue` overrides if structural markup changes or unique DOM elements (e.g. classic window titlebar buttons in `old-school`) are strictly necessary.
2. **Strict Attribute Selectors**:
   - Preset root selectors must use space-separated attribute selectors (`[data-preset~="glassmorphic"]`), **never** substring matching (`*=`).
3. **No `!important` Flags**:
   - Theme rules must not use `!important` to allow seamless runtime preset switching in `AppHeader.vue`.
4. **Cascading Fallback**:
   - Each preset falls back cleanly to `default` (or `modern` if based on modern) for any unspecified components or tokens.

---

## 5. Notes

Synced documentation (apps/showcase/pages/presetting/index.vue), skill (.agents/skills/katlux-presets/creating-a-preset.md), and MCP helper (packages/katlux-mcp-helper/src/tools/getPreset.ts) with the three new presets and the required monorepo build + npm install linking steps.

---

## 6. Acceptance Criteria

- [x] **Package Scaffolding (`packages/`)**:
- [x] **Showcase Integration**:
- [x] **Documentation & Skill Sync**:
- [ ] **Visual Verification**:
