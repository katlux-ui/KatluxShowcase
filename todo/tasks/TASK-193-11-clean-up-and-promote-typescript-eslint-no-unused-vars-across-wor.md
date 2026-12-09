# [TASK-193-11] Clean up and promote @typescript-eslint/no-unused-vars across workspace

- **Status**: `[ ] TODO`
- **Priority**: `P3 (Low)`
- **Target Milestone**: `v0.5.0-alpha`
- **Component / Package**: eslint
- **Type**: `Refactor`
- **Related Tasks**: TASK-193-02
- **Assignee**: Unassigned
- **Created At**: 2026-12-09T20:52:04.429Z

---

## 1. Objective

@typescript-eslint/no-unused-vars currently emits 1,115 warnings across 335 files (in addition to JS-only no-unused-vars violations once core no-unused-vars is properly scoped away from TS/Vue). Because this spans 335 files across all packages, showcase, and tests, it must be cleaned up separately from smaller rule promotions. Note: can be executed in per-package commits if needed.

---

## 2. Scope & Requirements

eslint.config.mjs and 335+ files across packages/*, apps/showcase, tests/, and scripts/

---

## 3. Acceptance Criteria

- [ ] Audit and clean up @typescript-eslint/no-unused-vars warnings in packages/* runtime source files (or prefix intentional unused parameters with _)
- [ ] Audit and clean up @typescript-eslint/no-unused-vars warnings in apps/showcase and tests/ (and JS no-unused-vars in .js/.mjs scripts)
- [ ] Promote @typescript-eslint/no-unused-vars (and JS-scoped no-unused-vars) to error in eslint.config.mjs
- [ ] Verify npm run ai:check and npm run ai:test pass cleanly
