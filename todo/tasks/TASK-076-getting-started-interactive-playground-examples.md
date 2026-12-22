# [TASK-076] Add Interactive Playground Examples to `/home/getting-started`

- **Status**: `PAUSED (Feature Freeze)`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `post-opensource`
- **Component / Package**: `apps/showcase` (`apps/showcase/pages/home/getting-started.vue`)
- **Related Tasks**: `[BUG-087]`, `[TASK-070]`
- **Assignee**: Unassigned
- **Updated**: 2026-12-22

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

## 3. Acceptance Criteria

- [ ] Interactive example(s) render and function cleanly on `/home/getting-started` across supported presets.
- [ ] `docs/features/home/getting-started.feature` covers the new interactive behavior with strict Playwright-BDD assertions (no silent `isVisible()` guards).
- [ ] `npm run ai:check` passes cleanly.
