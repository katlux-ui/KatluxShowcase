# [TASK-111] Integrate ESLint into ai:check, verify, and verify:full for CI Parity

- **Status**: `[x] CLOSED`
- **Priority**: `P1 (High)`
- **Target Milestone**: `v0.4.0-alpha`
- **Component / Package**: scripts/ai-check.mjs, package.json
- **Type**: `DEBT`
- **Assignee**: Unassigned
- **Created At**: 2026-11-20T16:20:44.630Z
- **Updated**: 2026-11-20
- **Closed At**: 2026-11-20T16:31:17.133Z

---

## 1. Objective

CI (`.github/workflows/ci.yml`) runs `npm run lint`, and `README.md:86,95` documents `npm run ai:check` as running "Fast monorepo typechecks & lint checks", but `scripts/ai-check.mjs`, `npm run verify`, and `npm run verify:full` never run ESLint.

---

## 2. Scope & Requirements

Add ESLint execution to `scripts/ai-check.mjs` and `package.json` (`verify` / `verify:full`) for full CI parity.

---

## 3. Acceptance Criteria

- [x] Integrate ESLint verification (`npm run lint`) into `scripts/ai-check.mjs` (or as a default phase in `npm run ai:check`) and `package.json` (`verify` / `verify:full`) so `ai:check` matches CI's lint + typecheck gates and `README.md`'s documented behavior.
