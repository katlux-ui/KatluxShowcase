# [TASK-184-06] Expand Vitest per-package coverage thresholds across all 9 packages

- **Status**: `[x] CLOSED`
- **Priority**: `P1 (High)`
- **Target Milestone**: `post-opensource`
- **Component / Package**: Monorepo (`vitest.config.ts`, all 9 `packages/*`)
- **Type**: `Testing / Infrastructure`
- **Parent Task**: `TASK-184`
- **Assignee**: Unassigned
- **Created At**: 2026-11-29T01:40:00.000Z
- **Updated**: 2026-12-02
- **Closed At**: 2026-12-02T09:48:39.407Z

---

## 1. Objective

`vitest.config.ts` currently measures coverage only globally and includes only 2 of the 9 workspace packages (`packages/katlux-providers/services/**` and `packages/katlux-toolkit/src/runtime/**`). Expand coverage `include` globs and configure explicit per-package coverage thresholds across all 9 workspace packages (`katlux-providers`, `katlux-toolkit`, `katlux-block-charts`, `katlux-block-ecommerce`, `katlux-preset-dark`, `katlux-preset-modern`, `katlux-mcp-core`, `katlux-mcp-helper`, `katlux-mcp-workflow`).

Note: Coordinate with `TASK-209` (moving orphaned unit tests in blocks/presets from `src/` into `tests/`) so newly measured packages have their unit specs collected by Vitest.

---

## 2. Scope & Requirements

- `vitest.config.ts`
- Coverage verification across all 9 packages under `packages/*`

---

## 3. Notes

Expanded vitest.config.ts coverage include globs and enforced explicit per-package coverage thresholds (statements, branches, functions, lines) across all 9 workspace packages. Added a runtime plugin unit test for @katlux/preset-dark so all 9 packages have non-zero enforced coverage. Verified with npm run test:coverage (exit 0) and npm run ai:check (0 errors across all 13 targets).

---

## 4. Acceptance Criteria

- [x] `vitest.config.ts` includes source files from all 9 workspace packages in coverage measurement
- [x] Per-package coverage thresholds (including branches) are enforced in `vitest.config.ts` for all 9 packages
- [x] `npm run test:coverage` (or equivalent coverage run) and `npm run ai:check` pass cleanly across all 9 packages
