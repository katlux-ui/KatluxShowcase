# [TASK-313] Add real interactive TaskRecorder playground to `/home/getting-started`

- **Status**: `[ ] TODO`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `post-opensource`
- **Component / Package**: `apps/showcase` (`apps/showcase/pages/home/getting-started.vue`)
- **Type**: `Feature`
- **Related Tasks**: TASK-076
- **Assignee**: Unassigned
- **Created At**: 2026-12-25T02:43:05.108Z

---

## 1. Objective

`apps/showcase/pages/home/getting-started.vue` currently only includes a minimal `KTextbox` + `Reset` form preview (`KPanel.form-preview`, tracked in `TASK-076`) and static `<CodeBlock>` snippets for the TaskRecorder walkthrough. Newcomers have no real interactive playground on `/home/getting-started` to experience the TaskRecorder application live (date picking, adding/filtering tasks, reactive `markedDays` on `KCalendar`, and live state updates).

---

## 2. Scope & Requirements

- Extract or embed a self-contained interactive TaskRecorder mini-playground component on `apps/showcase/pages/home/getting-started.vue` (using `KGrid`, `KPanel`, `KDatePicker`, `KCalendar`, `KTextbox`, `KTextarea`, and `KButton`).
- Support picking a date, adding tasks with title/description, filtering tasks for the selected day, highlighting `markedDays` on `KCalendar`, deleting/resetting tasks, and resetting to initial sample data.
- Keep the existing `KPanel.form-preview` or fold it cleanly into the playground without breaking the existing scenario in `docs/features/home/getting-started.feature`.
- Add BDD coverage in `docs/features/home/getting-started.feature` with strict step assertions in `tests/bdd/steps/`.

---

## 3. Acceptance Criteria

- [ ] `/home/getting-started` renders a real interactive TaskRecorder playground (pick dates with `KDatePicker`/`KCalendar`, add/view/clear tasks, reactive `markedDays`, and reset/sample data controls).
- [ ] The playground uses showcase conventions (`ShowcaseViewer` or `KPanel`, `<script setup lang="ts">`, auto-imported `K*` components without top-level imports, and CSS custom property tokens with no inline styles).
- [ ] Works cleanly across supported presets (`modern`, `dark`).
- [ ] `docs/features/home/getting-started.feature` covers the interactive TaskRecorder playground with strict Playwright-BDD assertions (no silent `isVisible()` guards), and `node scripts/audit-bdd-steps.mjs` passes.
- [ ] `npm run ai:check` and `npm run ai:test:bdd` pass cleanly.
