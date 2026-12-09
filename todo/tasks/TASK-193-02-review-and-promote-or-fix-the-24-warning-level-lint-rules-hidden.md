# [TASK-193-02] Review and promote or fix the 24 warning-level lint rules hidden by lint --quiet

- **Status**: `[ ] TODO`
- **Priority**: `P3 (Low)`
- **Target Milestone**: `v0.5.0-alpha`
- **Component / Package**: eslint
- **Type**: `Refactor`
- **Related Tasks**: None
- **Assignee**: Unassigned
- **Created At**: 2026-12-09T18:37:47.840Z

---

## 1. Objective

24 ESLint rules are configured at warning level and hidden by `lint --quiet` (including `no-unused-vars`, `no-empty`, and `vue/no-dupe-keys`), allowing latent defects to accumulate unnoticed.

---

## 2. Scope & Requirements

eslint.config.* and affected workspace source/test files

---

## 3. Acceptance Criteria

- [ ] List and review all 24 warning-level ESLint rules suppressed by lint --quiet
- [ ] Fix violations and promote appropriate rules (including no-unused-vars, no-empty, vue/no-dupe-keys) to error or document intentional exceptions
- [ ] Verify npm run ai:check and npm run ai:test pass cleanly
