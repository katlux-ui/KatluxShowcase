# Contributing to Katlux UI

Thank you for your interest in contributing to Katlux UI! 🎉

Katlux is a modern, high-performance UI toolkit and framework for Nuxt 3 applications. We welcome contributions of all kinds: bug fixes, new features, documentation improvements, component presets, and feedback.

Please take a moment to read this guide before submitting issues or pull requests.

---

## Code of Conduct

All contributors and participants are expected to uphold our [Code of Conduct](./CODE_OF_CONDUCT.md). Please treat everyone with respect, patience, and kindness.

---

## Monorepo Architecture

Katlux is structured as an npm workspaces monorepo:

```
KatluxShowcase/
├── apps/
│   └── showcase/              # Nuxt 3 documentation & demo application
├── packages/
│   ├── katlux-toolkit/        # Core Nuxt module, components, presets & composables
│   ├── katlux-providers/      # Data providers, client caching & state management
│   ├── katlux-preset-modern/  # Modern design preset overrides & tokens
│   ├── katlux-preset-dark/    # Dark mode preset overrides & tokens
│   ├── katlux-block-charts/   # Charting blocks (Line, Bar, Pie, etc.)
│   ├── katlux-block-ecommerce/# eCommerce blocks
│   ├── katlux-mcp-core/       # Core MCP server, AST/SFC introspection & validation
│   ├── katlux-mcp-helper/     # MCP helper utilities & shared runtime
│   └── katlux-mcp-workflow/   # MCP task & workflow management server
├── tests/                     # Integration and Playwright E2E tests
└── .agents/skills/            # AI skill documentation (KATLUX_INDEX.md, katlux-*)
```

### Component Architecture

Each component in `@katlux/toolkit` follows a strict three-part architecture:

1. **Global Wrapper (`<ComponentName>.global.vue`)**:
   - Defines the public prop types and default values.
   - Resolves the preset template using `usePresetComponent('<ComponentName>', DefaultTemplate)`.
   - Forwards slots, props, and events.

2. **Logic Composable (`<ComponentName>.logic.ts`)**:
   - Pure, decoupled business logic and reactive state.
   - Independent of templates and DOM wherever possible.
   - Co-located with a unit test (`<ComponentName>.logic.spec.ts`).

3. **Preset Templates (`presets/<presetName>/components/<ComponentName>/<ComponentName>.vue`)**:
   - Presentation layer written in Pug and SCSS.
   - Consumes the logic composable (`use<ComponentName>Logic()`).
   - Uses Katlux CSS design tokens (`var(--katlux-*)`).

---

## Development Setup

### Prerequisites

- **Node.js**: `>= 20.19.0` (LTS recommended)
- **npm**: `>= 9.0.0`
- **Git**

### Installation

1. Fork the repository on GitHub and clone your fork:
   ```bash
   git clone https://github.com/<your-username>/KatluxShowcase.git
   cd KatluxShowcase
   ```

2. Install dependencies and prepare workspace package stubs/types:
   ```bash
   npm install
   npm run dev:packages
   ```

3. Verify your local environment (optional):
   ```bash
   npm run ai:check
   npm run ai:test
   ```

4. Start the showcase app in development mode:
   ```bash
   npm run dev
   ```
   Open [http://localhost:3000](http://localhost:3000) in your browser.

---

## Reporting Bugs & Requesting Features

Bug reports and feature requests are tracked through **GitHub Issues**:

- 🐛 **Bug Reports**: Open an issue using our [Bug Report Template](https://github.com/katlux-ui/KatluxShowcase/issues/new?template=bug_report.md). Include steps to reproduce, package versions, and a minimal reproduction snippet.
- 💡 **Feature Requests**: Open an issue using our [Feature Request Template](https://github.com/katlux-ui/KatluxShowcase/issues/new?template=feature_request.md). Describe the proposed API, use case, and target package.
- 💬 **Discussions & Questions**: For open-ended questions, design discussions, and community conversations, please use [GitHub Discussions](https://github.com/katlux-ui/KatluxShowcase/discussions).

---

## Testing Guidelines

We use **Vitest** for unit and composable testing, and **Playwright** for end-to-end tests.

### Running Unit Tests

Run the full unit test suite:
```bash
npm run test:unit
```

To run tests in watch mode:
```bash
npx vitest
```

To run a specific test file:
```bash
npx vitest packages/katlux-toolkit/tests/components/KButton/KButton.logic.spec.ts
```

### Rules for Unit Tests
- **Every component must have a unit test**: Whenever you create or modify a component's logic composable, add or update its `<ComponentName>.logic.spec.ts`.
- **Test reactive state transitions**: Verify computed properties, emit calls, and edge cases (e.g. empty arrays, undefined values, disabled states).
- **Fast execution**: Keep unit tests fast and isolated. Avoid DOM dependencies unless necessary; use mocks for browser APIs.

### Testing Architecture & Special Considerations

1. **`KIcon` and `import.meta.glob`**:
   - `KIcon` dynamically discovers SVG icons via Vite's `import.meta.glob`.
   - In headless unit tests (Vitest + happy-dom), `import.meta.glob` returns empty because no Vite dev server is running.
   - Therefore, `KIcon.logic.spec.ts` focuses on verifying pure utility logic (`formatSize`, width/height calculations, and defaults). Full SVG visual rendering is verified via Playwright E2E browser tests.

2. **Universal SSR Hydration Bridge in Vitest**:
   - `@katlux/providers` is completely framework-agnostic and provides `DefaultHydrationAdapter` and universal context (`{ event, payload }`).
   - Provider business logic, caching strategies (Memory, LocalStorage, IndexedDB, Session), filtering, and sorting run standalone without framework globals. Full SSR hydration bridging is provided by `@katlux/toolkit` via `NuxtHydrationAdapter`.

3. **Playwright E2E Testing**:
   - Playwright is configured in `playwright.config.ts` for browser-level validation (`npm run test:e2e`).
   - While in alpha, E2E tests focus on showcase smoke tests. Expanding full end-to-end user journey tests across all complex components (Gantt, Datatable pagination, Tree selection) is a key roadmap priority before the 1.0.0 release. Contributors are welcome to contribute new E2E test specs in `tests/e2e/`.

---

## Development Workflow & Guidelines

### Adding a New Component

1. Create a directory in `packages/katlux-toolkit/src/runtime/components/<ComponentName>/`.
2. Implement:
   - `<ComponentName>.logic.ts`: State management and exported interfaces.
   - `<ComponentName>.logic.spec.ts`: Unit tests covering all logic paths.
   - `<ComponentName>.global.vue`: Global auto-register wrapper using `usePresetComponent`.
3. Add the default template in `packages/katlux-toolkit/src/runtime/presets/default/components/<ComponentName>/<ComponentName>.vue`.
4. Document props, events, slots, and examples in:
   - Relevant skill file (e.g. `.agents/skills/katlux-components/SKILL.md`)
   - Showcase app under `apps/showcase/pages/components/`

### Styling & CSS Tokens

- Never hardcode colors or arbitrary spacing. Always use Katlux CSS variables (e.g., `var(--primary-color)`, `var(--surface-ground)`, `var(--border-radius)`).
- Use SCSS and Pug syntax consistent with existing components.

---

## Git & Commit Guidelines

We follow the [Conventional Commits](https://www.conventionalcommits.org/) specification:

- `feat:` A new feature or component
- `fix:` A bug fix
- `docs:` Documentation changes
- `test:` Adding or refactoring tests
- `refactor:` Code change that neither fixes a bug nor adds a feature
- `chore:` Changes to build process, tooling, or dependencies

**Example**:
```
feat(toolkit): add dismissible banner support to KAlert
fix(providers): prevent memory leak in useRequestProvider onUnmounted
docs(reference): update KCompositeInput props table
```

---

## Pull Request Process

1. **Branching**: Create a feature branch from `dev`:
   ```bash
   git checkout -b feat/my-awesome-feature
   ```
2. **Verify locally**:
   ```bash
   npm run build:packages
   npm run lint
   npm run typecheck:all
   npm run build:showcase
   npm run test:unit
   ```
   *(Or run `npm run verify` to execute the full package build, lint, typecheck, showcase build, and compact test suite.)*
3. **Commit & Push**: Push your branch and open a Pull Request against the `dev` branch.
4. **Fill in the PR template**: Clearly describe what was changed, motivation, and how it was tested.
5. **CI checks**: GitHub Actions will automatically verify builds, linting, typechecking, unit tests with coverage, and E2E/BDD suites.

---

## Licensing & Contributor Agreement (CLA / DCO)

Katlux uses an **inbound = outbound** policy under the [Apache License, Version 2.0](./LICENSE) (Section 5, *Submission of Contributions*). You do **not** need to sign a separate CLA or DCO to contribute: by submitting a pull request or other contribution to this repository, you agree that your contribution is licensed under the Apache License, Version 2.0.

---

## Publishing & Releases (Maintainers)

Packages are published to npm using the unified monorepo release CLI (`publish.mjs`):

- `npm run release`: Interactive release runner (validates `CHANGELOG.md`, runs `build:packages` + `typecheck:all` + `lint` + `npm run test:coverage`, bumps versions/dependencies in topological order, pre-builds all packages, and publishes to npm with 2FA OTP retry and atomic rollback).
- `npm run release:dry`: Simulates the full release plan without modifying files or publishing (`node publish.mjs --dry-run`).
- `npm run release:tags`: Synchronizes npm `dist-tags` (`alpha`, `beta`, `rc`, `latest`) across workspace packages (`node publish.mjs --sync-tags`) with pre-release `latest` protection.
- `node publish.mjs --update-changelog`: Auto-generates a new `CHANGELOG.md` entry from Conventional Commits since the last git tag prior to release.

For local testing of publishing workflows, copy `.npmrc.example` to `.npmrc` and insert your personal access token. **Never commit `.npmrc` to git** (it is ignored by `.gitignore`).
