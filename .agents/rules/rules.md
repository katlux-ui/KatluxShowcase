# Antigravity Agent Rules

**Core Identity**: 
- **This is a UI toolkit.** All code written should be generic, reusable, and structured for a UI component library.
- **Strict Project Isolation & Confidentiality**: Never ever mention or reference any other user project, client repository, or internal application name in this codebase, documentation, commit messages, or comments. Katlux is an independent open toolkit.

**Component Development Standards (Toolkit, Presets, Blocks)**:
1. **Unit & Edge-Case Testing**:
   - Whenever a component is added, refactored, or modified (in `@katlux/toolkit`, presets, or blocks), create or update corresponding unit/edge-case tests to maintain high test coverage and prevent regressions.
2. **Accessibility (A11y) & WAI-ARIA**:
   - Components adhere to WAI-ARIA guidelines: correct ARIA roles (`role="dialog"`, `role="tablist"`, `role="grid"`, etc.), focus traps, keyboard navigation (`Enter`, `Space`, `Escape`), and accessible input clip states (never `display: none` for interactive form elements).
3. **Translation-First Labels & Clean Props Interface**:
   - User-facing UI text, `aria-label`s, placeholders, empty state messages, button labels, and JavaScript/TypeScript strings use internationalization translation functions (`t('...')` / `:aria-label="t('...')"`).
   - Avoid hardcoded English strings or static fallbacks (`|| ''`).
   - Do not bloat component props with extra label properties (e.g. `ariaLabel`, `prevAriaLabel`). Keep component API surfaces clean and unburdened.
4. **CSS Variables & Preset Selectors**:
   - Styling properties (colors, fonts, sizes, borders, border-radii, shadows, gaps, margins, paddings, transitions) use CSS variables (e.g. `var(--primary-500)`, `var(--border-radius-md)`, `var(--component-gap)`).
   - Avoid hardcoded static values for design tokens.
   - Preset root selectors use space-separated attribute selectors (`[data-preset~="preset-name"]`) rather than substring matching (`*=`).
   - Do not apply `!important` to preset theme rules to enable dynamic switching between active presets.
5. **No Inline Styling**:
   - Do not use inline styling (`style="..."` attributes) in template components. All styling is implemented within scoped CSS/SCSS blocks (`<style lang="scss" scoped>`) using semantic class names.
6. **No Deep Relative Imports (Use Defined Aliases)**:
   - Do not use deep relative imports (e.g., `../../../../composables/...`). Use defined framework or workspace module aliases (such as `#toolkit/composables/...`, `#toolkit/components/...`, etc.) for clean import paths.
7. **Zero-Import Standard**:
   - All `K*` components (`KDatatable`, `KModal`, etc.), `C*` provider classes (`CAPIFlatServerDataProvider`, `CFlatClientDataProvider`, etc.), and `E*` enums (`ECacheStrategy`, `EDataFilterOperator`) are globally auto-imported by the Nuxt module.
   - **DO NOT generate top-level import statements for Katlux components, providers, or enums in Vue SFC files.**

**Documentation & Synchronization Rules**:
- **Continuous Reference Sync**: Whenever the project is updated, a component/preset/block is added, core logic is refactored, or NPM packages are published/bumped, update the relevant split skill file(s) to keep all package versions, component APIs, design tokens, and instructions accurate and up-to-date.
- **Task Management & Token Optimization**:
  - **Single Centralized Location**: Keep **all** task and debt files unified in the root `todo/` directory (`todo/tasks/` and `todo/archive/`). Do not create scattered `todo` folders inside individual packages (`packages/*`).
  - Always read `todo/INDEX.md` first to check task statuses, priorities, or pick up a task (~500 tokens).
  - When working on a task, load **only** its specific atomic file in `todo/tasks/TASK-XXX-*.md` (~300 tokens).
  - Do **not** read or scan files in `todo/archive/` unless explicitly instructed to review historical release manifests.
  - When completing a task, update its checkbox to `[x] DONE` in `todo/tasks/`, move the file to `todo/archive/<milestone>/tasks/`, and update `todo/archive/<milestone>/INDEX.md` and `todo/INDEX.md`.
- **AI-Condensed Testing & Diagnostics**:
  - Always use `npm run ai:check` to verify TypeScript compilations (<30 tokens). NEVER run raw verbose typechecks (`npx nuxi typecheck`, verbose `tsc`) that dump thousands of terminal tokens into conversation history.
  - Always use `npm run ai:test` (e.g. `npm run ai:test -- packages/katlux-mcp/tests/tools.spec.ts` or `npm run ai:test:changed`) to execute unit tests (<25 tokens on pass). NEVER run verbose test commands (`npm test`, `--reporter=verbose`) which output 150,000+ lines.
  - Target specific files during iterations: `npx vitest run <path/to/spec.ts>` or `npm run test:changed`.
  - NEVER execute full Playwright end-to-end suites (`npm run test:e2e`, `npm run test:bdd`) during pairing unless explicitly requested by the user.

Please refer to the Katlux skill files for specific APIs, styling guidelines, and best practices. **Load only the skill(s) relevant to your current task**:
- [katlux-config](../skills/katlux-config/SKILL.md) — project setup, packages, dev standards
- [katlux-components](../skills/katlux-components/SKILL.md) — UI component APIs
- [katlux-providers](../skills/katlux-providers/SKILL.md) — data management, providers, composables
- [katlux-presets](../skills/katlux-presets/SKILL.md) — preset system, theming, custom layouts
- [katlux-tokens](../skills/katlux-tokens/SKILL.md) — CSS custom properties and design tokens
