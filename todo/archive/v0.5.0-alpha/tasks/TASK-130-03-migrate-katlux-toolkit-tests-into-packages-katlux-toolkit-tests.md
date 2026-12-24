# [TASK-130-03] Migrate @katlux/toolkit tests into packages/katlux-toolkit/tests/ and remove build cleanup hack

- **Status**: `[x] CLOSED`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `v0.5.0-alpha`
- **Component / Package**: `@katlux/toolkit` (`packages/katlux-toolkit/**`)
- **Type**: `Refactor`
- **Parent Task**: `TASK-130`
- **Related Tasks**: TASK-130-01
- **Assignee**: Unassigned
- **Created At**: 2026-11-24T14:52:37.868Z
- **Updated**: 2026-11-24
- **Closed At**: 2026-11-24T20:04:01.066Z

---

## 1. Objective

`@katlux/toolkit` stores `.spec.ts` files inside `src/runtime/**`, causing `nuxt-module-build` to compile test files into `dist/` and requiring a post-build `fs.unlinkSync` cleanup workaround in `package.json`.

---

## 2. Scope & Requirements

- Move all `packages/katlux-toolkit/src/**/*.spec.ts` files into 1:1 mirrored paths under `packages/katlux-toolkit/tests/**` (stripping `src/runtime/` or `src/`), placing multi-component specs in `tests/integration/`.
- Consolidate `*.branches.spec.ts` / `*.extra.branches.spec.ts` files into `<SourceName>.spec.ts` or `<SourceName>.<aspect>.spec.ts` and update imports to `#toolkit/*` / `@katlux/toolkit/*` aliases.
- Remove the `.spec.` cleanup script from `packages/katlux-toolkit/package.json` and verify `nuxt-module-build` outputs zero test files.

---

## 3. Acceptance Criteria

- [x] All `*.spec.ts` files under `packages/katlux-toolkit/src/**` are moved to 1:1 mirrored paths under `packages/katlux-toolkit/tests/**` (and multi-module specs such as `ToolkitVirtualAndCombobox` into `tests/integration/`).
- [x] Fragmented `*.branches.spec.ts` and `*.extra.branches.spec.ts` files are consolidated into `<SourceName>.spec.ts` or `<SourceName>.<aspect>.spec.ts` using `#toolkit/*` / `@katlux/toolkit/*` aliases and outer `describe('<SymbolName>')` blocks.
- [x] The post-build `.spec.` file deletion hack is removed from `packages/katlux-toolkit/package.json`, and `npm run build` produces a clean `dist/` with zero `.spec.*` artifacts.
- [x] `npm run typecheck:toolkit` and `npm run ai:test` pass cleanly.
