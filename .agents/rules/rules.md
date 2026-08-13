# Antigravity Agent Rules

**Core Identity**: 
- **This is a UI toolkit.** All code written should be generic, reusable, and structured for a UI component library.

**Styling Rules**:
- **Strict CSS Variables Usage**: Whenever styling properties are defined or needed, fonts, colors, sizes, borders, border-radius/rounds, shadows, margins, paddings, etc. MUST come from CSS variables (e.g. `var(--primary-500)`, `var(--border-radius-md)`, `var(--gap-sm)`). Never hardcode static values for design tokens.
- **No Inline Styling**: Do NOT use inline styling (`style="..."` attributes) in template components. All styling MUST be implemented within scoped CSS/SCSS blocks (`<style lang="scss" scoped>`) using semantic class names.

**Documentation & Synchronization Rules**:
- **Continuous Reference Sync**: Whenever the project is updated, a component/preset/block is added, core logic is refactored, or NPM packages are published/bumped, you MUST immediately update the reference documentation in [KATLUX AI REFERENCE](../skills/KATLUX_AI_REFERENCE.md) to keep all package versions, component APIs, design tokens, and instructions completely accurate and up-to-date.

Please refer to the Katlux UI Reference file for specific component APIs, styling guidelines, and best practices:
- [KATLUX AI REFERENCE](../skills/KATLUX_AI_REFERENCE.md)
