# [TASK-009] Automated BDD Test Runner for `docs/features/`
- **Status**: `[x] DONE`
- **Priority**: `P1 (High)`
- **Completed Date**: 2026-09-21
- **Target Milestone**: `v0.2.0-alpha`
- **Component / Package**: Entire Repository / Showcase
- **Assignee**: Antigravity Agent
- **Description**:
  Integrated Playwright-BDD to bind 23 Gherkin `.feature` specifications in `docs/features/` to executable Playwright test definitions with automated CI regression testing.
- **Key Implementation Details**:
  - **Tooling Setup**: Added `playwright-bdd` and configured `playwright.bdd.config.ts` linking feature files to step definitions with automatic output code-generation into `.features-gen/`.
  - **Step Definitions Architecture**: Implemented `tests/bdd/steps/common.steps.ts` and `tests/bdd/steps/features.steps.ts`, comprehensively covering navigation, component interaction, assertions, and DataTable outlines across all 23 feature files (354 Gherkin step variations mapped).
  - **NPM Scripts**: Added `"bdd:gen": "bddgen -c playwright.bdd.config.ts"` and `"test:bdd": "bddgen -c playwright.bdd.config.ts && playwright test -c playwright.bdd.config.ts"`.
  - **CI Workflow Integration**: Updated `.github/workflows/ci.yml` with a dedicated automated BDD feature execution step.
- **Verification**:
  - Command: `npm run bdd:gen` (successfully parsed and generated test files for all 23 features, exit code 0).
