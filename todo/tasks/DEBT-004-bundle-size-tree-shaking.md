# [DEBT-004] Bundle Size Optimization & Tree-Shaking Validation

- **Status**: `[ ] TODO`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `v1.0.0-GA`
- **Component / Package**: `@katlux/toolkit` build output
- **Assignee**: Unassigned

---

## Description
Verify that consuming applications importing only a single component (e.g. `import { KButton } from '@katlux/toolkit'`) do not bundle the entire component library.

---

## Tasks & Acceptance Criteria
- [ ] Run `rollup-plugin-visualizer` / `vite-bundle-visualizer` on showcase and package builds.
- [ ] Confirm sideEffects field in `package.json` correctly isolates component styles.
- [ ] Ensure icons and chart modules are tree-shaken when unused.

---

## Verification
- Bundle analysis report and production build size validation.
