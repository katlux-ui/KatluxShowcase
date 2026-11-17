# [TASK-068] KIcon Multi-Color Brand Icons & Dynamic Component Support

- **Status**: `[ ] TODO`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `v0.3.0-alpha`
- **Component / Package**: `@katlux/toolkit` (`components/KIcon/**`)
- **Related Files**:
  - `packages/katlux-toolkit/src/runtime/components/KIcon/KIcon.global.vue`
  - `packages/katlux-toolkit/src/runtime/components/KIcon/KIcon.logic.ts`
  - `packages/katlux-toolkit/src/runtime/presets/default/components/KIcon/KIcon.vue`
  - `packages/katlux-toolkit/src/runtime/presets/default/assets/svg/`
  - `apps/showcase/components/KatluxLogo.vue`
  - `apps/showcase/pages/components/icon.vue`
- **Assignee**: Unassigned

---

## 1. Description
Enhance `KIcon` to serve both standard monochromatic UI glyphs (`chevron`, `folder`, `search`, etc.) and complex multi-color/brand icons or components (such as Katlux brand logos and custom Vue icon components).

---

## 2. Motivation & Current Limitations
1. **Monochrome vs. Multi-Color**:
   - Current `KIcon` relies on `fill="currentColor"` or `stroke="currentColor"`.
   - Multi-color brand assets (e.g. `KatluxLogo` with cyan `#06B6D4`, lime `#A3E635`, squircle dark background) cannot easily be rendered without hardcoding or creating separate one-off components.
2. **Component Delegation**:
   - `KIcon` currently only resolves icon names from its internal SVG cache and renders them as raw HTML via `v-html`.
   - It cannot delegate rendering to custom Vue components (e.g. `<KatluxLogo variant="full" size="hero" />`).

---

## 3. Architecture & Design

### Phase 1: Built-in Brand SVG Registration in Default Preset
- Add `katlux`, `katlux-icon`, and `katlux-logo` SVG assets to:
  `packages/katlux-toolkit/src/runtime/presets/default/assets/svg/`
- Ensure SVGs preserve multi-color fills rather than forcing `stroke="currentColor"` or `fill="currentColor"`.
- Support usage:
  ```pug
  KIcon(iconname="katlux" :width="32" :height="32")
  KIcon(iconname="katlux-logo" :width="142" :height="32")
  ```

### Phase 2: Dynamic Component & Slot Support in `KIcon`
- Extend `KIconProps` in `KIcon.logic.ts`:
  ```typescript
  export interface KIconProps {
    iconname?: string
    name?: string
    component?: any       // Vue Component object or registered component name
    width?: number | string
    height?: number | string
    rotate?: number | string
    variant?: string      // Forwarded to component if provided
    [key: string]: any    // Transparent prop pass-through
  }
  ```
- Update `KIcon.global.vue` to support:
  1. **Component delegation**: If `props.component` is passed, render `<component :is="props.component" v-bind="$attrs" />`.
  2. **Default slot**: If a slot is provided, wrap it inside the standard `KIcon` sizing container.
  3. **String fallback**: Standard preset SVG resolution via `useKIconLogic`.

---

## 4. Acceptance Criteria
- [ ] `KIcon(iconname="katlux")` renders the Katlux icon with intact brand colors.
- [ ] `KIcon(:component="KatluxLogo" variant="full" size="hero")` renders the brand logo component with zero style collision.
- [ ] Backward compatibility is 100% preserved for all existing 76+ `KIcon` usage sites across the project.
- [ ] Unit tests pass: `npm run test:unit`.
- [ ] Full verification script passes: `npm run verify`.

