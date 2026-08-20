# Antigravity Agent Rules

**Core Identity**: 
- **This is a UI toolkit.** All code written should be generic, reusable, and structured for a UI component library.

**Component Development Standards (Toolkit, Presets, Blocks)**:
1. **Mandatory Unit & Edge-Case Testing**:
   - Whenever any component is added, refactored, or modified (whether in `@katlux/toolkit`, presets, or blocks), you MUST create or update corresponding unit/edge-case tests to maintain 100% test coverage and ensure zero regressions.
2. **Strict Accessibility (A11y) & WAI-ARIA**:
   - Every component must adhere to WAI-ARIA guidelines: correct ARIA roles (`role="dialog"`, `role="tablist"`, `role="grid"`, etc.), focus traps, keyboard navigation (`Enter`, `Space`, `Escape`), and accessible input clip states (never `display: none` for interactive form elements).
3. **Translation-First Labels & Clean Props Interface**:
   - All user-facing UI text, `aria-label`s, placeholders, empty state messages, button labels, and JavaScript/TypeScript strings MUST use internationalization translation functions (`t('...')` / `:aria-label="t('...')"`).
   - Strictly prohibit hardcoded English strings or static fallbacks (`|| ''`).
   - Do NOT bloat component props with extra label properties (e.g. `ariaLabel`, `prevAriaLabel`). Keep component API surfaces clean and unburdened.
4. **Strict CSS Variables Usage for Styling**:
   - Styling properties (colors, fonts, sizes, borders, border-radii, shadows, gaps, margins, paddings, transitions) MUST use CSS variables (e.g. `var(--primary-500)`, `var(--border-radius-md)`, `var(--component-gap)`).
   - Never hardcode static values for design tokens.
5. **No Inline Styling**:
   - Do NOT use inline styling (`style="..."` attributes) in template components. All styling MUST be implemented within scoped CSS/SCSS blocks (`<style lang="scss" scoped>`) using semantic class names.
6. **No Deep Relative Imports (Use Defined Aliases)**:
   - Do NOT use deep relative imports (e.g., `../../../../composables/...`). Always use defined framework or workspace module aliases (such as `#toolkit/composables/...`, `#toolkit/components/...`, etc.) for robust, clean import paths.

**Documentation & Synchronization Rules**:
- **Continuous Reference Sync**: Whenever the project is updated, a component/preset/block is added, core logic is refactored, or NPM packages are published/bumped, you MUST immediately update the reference documentation in [KATLUX AI REFERENCE](../skills/KATLUX_AI_REFERENCE.md) to keep all package versions, component APIs, design tokens, and instructions completely accurate and up-to-date.

Please refer to the Katlux UI Reference file for specific component APIs, styling guidelines, and best practices:
- [KATLUX AI REFERENCE](../skills/KATLUX_AI_REFERENCE.md)
