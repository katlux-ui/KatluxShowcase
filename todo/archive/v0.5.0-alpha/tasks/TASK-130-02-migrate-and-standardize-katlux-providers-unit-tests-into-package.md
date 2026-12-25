# [TASK-130-02] Migrate and standardize @katlux/providers unit tests into packages/katlux-providers/tests/

- **Status**: `[x] CLOSED`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `v0.5.0-alpha`
- **Component / Package**: `@katlux/providers` (`packages/katlux-providers/**`)
- **Type**: `Refactor`
- **Parent Task**: `TASK-130`
- **Related Tasks**: TASK-130-01
- **Assignee**: Unassigned
- **Created At**: 2026-11-24T14:52:37.771Z
- **Updated**: 2026-11-24
- **Closed At**: 2026-11-24T18:24:08.370Z

---

## 1. Objective

`@katlux/providers` mixes unit, branch-coverage, and task-regression `.spec.ts` files inside `services/**`, cluttering source folders and coupling tests with production `tsconfig.json`.

---

## 2. Scope & Requirements

- Move all `packages/katlux-providers/services/**/*.spec.ts` files into mirrored folders under `packages/katlux-providers/tests/**`.
- Consolidate or rename `*.branches.spec.ts`, `*.deep.branches.spec.ts`, and `TASK-*` specs to `<SourceName>.spec.ts` or `<SourceName>.<aspect>.spec.ts`, updating imports to `@katlux/providers` aliases where appropriate.

---

## 3. Acceptance Criteria

- [x] All `*.spec.ts` files under `packages/katlux-providers/services/**` are moved to 1:1 mirrored paths under `packages/katlux-providers/tests/**` with zero `.spec.ts` files remaining in `services/`.
- [x] Fragmented `*.branches.spec.ts`, `*.deep.branches.spec.ts`, and `TASK-*` spec filenames are consolidated into `<SourceName>.spec.ts` or renamed to `<SourceName>.<aspect>.spec.ts`, with outer `describe('<SymbolName>')` matching the target unit.
- [x] `unbuild` output (`packages/katlux-providers/dist/`), `npm run typecheck:providers`, and `npm run ai:test` pass cleanly.
