# [DEBT-026] Test Suite Ref-API Mock Cleanup, Coverage Thresholds & Missing Showcase Demos (Process Findings)

- **Status**: `[x] CLOSED`
- **Priority**: `P3 (Low / Test Quality & Documentation)`
- **Target Milestone**: `v0.4.0-alpha`
- **Component / Package**: `tests/`, `apps/showcase`, `.agents/skills`
- **Related Files**: `tests/unit/`, `tests/pages/components/`, `publish.mjs`, `.agents/skills/katlux-config/SKILL.md`
- **Assignee**: AI Agent

---

## Description

The process and test quality review identified several maintenance gaps across test suites and documentation:

1. **Deprecated Ref-API Mocks in Tests**:
   - 9 test spec files continue to mock the removed legacy `Ref API` (e.g. `{ value: ... }`), passing only because of compatibility shims in the provider bridge.

2. **Shallow Assertions in Component Tests**:
   - In `tests/pages/components`, 44 out of 167 `expect()` statements only check `.exists()`, without validating content, state, or user interaction responses.

3. **Missing CI Coverage Threshold**:
   - No minimum coverage threshold is enforced in CI, allowing regressions in untested branches (such as virtual scroll + encrypted provider combinations).

4. **Outdated Publishing Script References**:
   - `SKILL.md` documents a non-existent `publish-beta.mjs` script instead of the actual `scripts/publish.mjs`.

5. **Missing Showcase Demos for v0.3.0 Epics**:
   - Several major completed features lack dedicated demo pages in `apps/showcase`:
     - Key Pinning & Key Storage
     - Re-encryption & Dataset Migration
     - Multi-KID Blind Index Search

---

## Acceptance Criteria

- [x] **Modernize Test Mocks**:
  - Refactored all 9 legacy test specs to mock standard reactive provider interfaces instead of the deprecated Ref API (`packages/katlux-preset-modern/src/runtime/components/modern-components.spec.ts`, `packages/katlux-block-charts/src/runtime/composables/useChartData.spec.ts`, `packages/katlux-toolkit/src/runtime/components/KPagination/KPagination.logic.spec.ts`, `packages/katlux-toolkit/src/runtime/components/KTree/KTree.logic.spec.ts`, `packages/katlux-toolkit/src/runtime/components/KCompositeInput/KCompositeInput.logic.spec.ts`, `packages/katlux-toolkit/src/runtime/components/KTreeView/KTreeView.logic.spec.ts`, `packages/katlux-toolkit/src/runtime/components/KDatatable/KDatatable.logic.spec.ts`, `packages/katlux-toolkit/src/runtime/components/KDatatable/KDataIterator.logic.spec.ts`, `packages/katlux-toolkit/src/runtime/components/KTreePicker/KTreePicker.logic.spec.ts`).
- [x] **Deepen Component Assertions**:
  - Replaced all 44 shallow `.exists()` checks across 38 files in `tests/pages/components/` with meaningful attribute, text, DOM structure, and interaction assertions.
- [x] **Establish CI Coverage Thresholds**:
  - Added V8 coverage configuration with 80% thresholds (statements, branches, functions, lines) in `vitest.config.ts` for core packages (`@katlux/providers` and `@katlux/toolkit`).
- [x] **Fix Skill References**:
  - Corrected references in `.agents/skills/katlux-config/SKILL.md` to point to `publish.mjs`.
- [x] **Add Showcase Pages for v0.3.0 Epics**:
  - Created interactive showcase demo pages with full Pug templates and scoped SCSS:
    - Key Pinning & Storage: `apps/showcase/pages/providers/encryption/key-pinning.vue`
    - Dataset Migration & Re-encryption: `apps/showcase/pages/providers/encryption/migration.vue`
    - Multi-KID Blind Index Search: `apps/showcase/pages/providers/encryption/blind-index-search.vue`
  - Registered all new pages in `apps/showcase/assets/data/navigation.json`.
  - Added unit test assertions covering each new page in `tests/pages/providers.test.ts`.
