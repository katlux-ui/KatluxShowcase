# [TASK-184-06] Expand Vitest per-package coverage thresholds across all 9 packages

- **Status**: `[ ] TODO`
- **Priority**: `P1 (High)`
- **Target Milestone**: `post-opensource`
- **Component / Package**: Monorepo (`vitest.config.ts`, all 9 `packages/*`)
- **Type**: `Testing / Infrastructure`
- **Assignee**: Unassigned
- **Created At**: 2026-11-29T01:40:00.000Z
- **Updated**: 2026-11-29

---

## 1. Objective

`vitest.config.ts` currently measures coverage only globally and includes only 2 of the 9 workspace packages (`packages/katlux-providers/services/**` and `packages/katlux-toolkit/src/runtime/**`). Expand coverage `include` globs and configure explicit per-package coverage thresholds across all 9 workspace packages (`katlux-providers`, `katlux-toolkit`, `katlux-block-charts`, `katlux-block-ecommerce`, `katlux-preset-dark`, `katlux-preset-modern`, `katlux-mcp-core`, `katlux-mcp-helper`, `katlux-mcp-workflow`).

Note: Coordinate with `TASK-209` (moving orphaned unit tests in blocks/presets from `src/` into `tests/`) so newly measured packages have their unit specs collected by Vitest.

---

## 2. Scope & Requirements

- `vitest.config.ts`
- Coverage verification across all 9 packages under `packages/*`

---

## 3. Acceptance Criteria

- [ ] `vitest.config.ts` includes source files from all 9 workspace packages in coverage measurement
- [ ] Per-package coverage thresholds (including branches) are enforced in `vitest.config.ts` for all 9 packages
- [ ] `npm run test:coverage` (or equivalent coverage run) and `npm run ai:check` pass cleanly across all 9 packages

