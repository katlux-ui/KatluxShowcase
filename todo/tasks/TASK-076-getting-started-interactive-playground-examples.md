# [TASK-076] Add Interactive Playground Examples to `/home/getting-started`

- **Status**: `[x] CLOSED`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `post-opensource`
- **Component / Package**: `apps/showcase` (`apps/showcase/pages/home/getting-started.vue`)
- **Related Tasks**: `[BUG-087]`, `[TASK-070]`
- **Assignee**: Unassigned
- **Updated**: 2026-12-25
- **Closed At**: 2026-12-25T02:39:16.251Z

---

## 1. Objective

Currently, `apps/showcase/pages/home/getting-started.vue` only presents static documentation and `<CodeBlock>` snippets for the TaskRecorder walkthrough. In the future, the Getting Started guide should include live, interactive playground example(s) so newcomers can experiment with Katlux components (e.g., `KTextbox`, `KButton`, reactive state bindings, or an embedded TaskRecorder mini-demo) directly on `/home/getting-started`.

---

## 2. Scope & Requirements

1. **Interactive Getting Started Playground**:
   - Add one or more live interactive component examples to `apps/showcase/pages/home/getting-started.vue` (such as a basic reactive `KTextbox` + `Reset` `KButton` form preview and/or an interactive TaskRecorder slice).
   - Follow showcase standards (`ShowcaseViewer` or `KPanel`, `<script setup lang="ts">`, zero top-level imports for auto-imported `K*` components, and CSS custom property tokens without inline styles).
2. **BDD Feature Coverage**:
   - Add/restore corresponding BDD scenario(s) in `docs/features/home/getting-started.feature` and strict assertions in `tests/bdd/steps/common.steps.ts` once the interactive playground is implemented.

---

## 3. Notes

Already implemented in commit adf42b72 (TASK-191): apps/showcase/pages/home/getting-started.vue includes the interactive KPanel.form-preview (reactive KTextbox + Reset button + .reactive-output) and docs/features/home/getting-started.feature covers it with strict assertions in common.steps.ts and theming.steps.ts. Verified: node scripts/audit-bdd-steps.mjs passed (9 files checked); npm run ai:test:bdd passed (89 passed, 5.4m); npm run ai:check passed across all 13 monorepo targets (0 errors).

---

## 4. Acceptance Criteria

- [x] Interactive example(s) render and function cleanly on `/home/getting-started` across supported presets.
- [x] `docs/features/home/getting-started.feature` covers the new interactive behavior with strict Playwright-BDD assertions (no silent `isVisible()` guards).
- [x] `npm run ai:check` passes cleanly.
