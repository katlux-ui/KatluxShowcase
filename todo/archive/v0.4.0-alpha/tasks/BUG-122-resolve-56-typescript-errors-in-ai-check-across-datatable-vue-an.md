# [BUG-122] Resolve 56 TypeScript errors in ai:check across datatable.vue and server data providers

- **Status**: `[x] CLOSED`
- **Priority**: `P1 (High)`
- **Target Milestone**: `v0.4.0-alpha`
- **Component / Package**: `@katlux/providers` (`packages/katlux-providers/**`), `apps/showcase/**`
- **Type**: `Bug`
- **Assignee**: Unassigned
- **Updated**: 2026-11-19

---

## 1. Objective

`npm run ai:check` fails with 56 TypeScript errors across `apps/showcase/pages/components/datatable.vue` (`getServerDemoKey` missing on `useDemoCrypto()`), `packages/katlux-providers/services/DataProvider/CFlatServerDataProvider.ts` (missing `_loadedThroughPage`, `mergeUniqueRows`, `applyAccumulatedPageData`, `_loadedQuerySignature`), and `packages/katlux-providers/services/DataProvider/CTreeServerDataProvider.ts` (duplicate `fetchAll` implementation and missing `_loadedQuerySignature`).

---

## 2. Scope & Requirements

- Fix `useDemoCrypto()` / `datatable.vue` mismatch.
- Fix `CFlatServerDataProvider.ts` and `CTreeServerDataProvider.ts` missing members and duplicate `fetchAll`.

---

## 3. Acceptance Criteria

- [x] Resolve `getServerDemoKey` type error in `apps/showcase/pages/components/datatable.vue`.
- [x] Resolve missing `_loadedThroughPage`, `mergeUniqueRows`, `applyAccumulatedPageData`, and `_loadedQuerySignature` errors in `CFlatServerDataProvider.ts` and `CTreeServerDataProvider.ts`, plus the duplicate `fetchAll` implementation in `CTreeServerDataProvider.ts`.
- [x] Run `npm run ai:check` and confirm 0 TypeScript errors.
