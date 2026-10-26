# [DEBT-026] Test Suite Ref-API Mock Cleanup, Coverage Thresholds & Missing Showcase Demos (Process Findings)

- **Status**: `[ ] TODO`
- **Priority**: `P3 (Low / Test Quality & Documentation)`
- **Target Milestone**: `v0.4.0-alpha`
- **Component / Package**: `tests/`, `apps/showcase`, `.agents/skills`
- **Related Files**: `tests/unit/`, `tests/pages/components/`, `publish.mjs`, `.agents/skills/katlux-config/SKILL.md`
- **Assignee**: Unassigned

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

1. **Modernize Test Mocks**:
   - Refactor the 9 legacy test specs to mock standard reactive provider interfaces instead of the deprecated Ref API.
2. **Deepen Component Assertions**:
   - Replace shallow `.exists()` checks with meaningful attribute, text, and interaction assertions.
3. **Establish CI Coverage Thresholds**:
   - Add coverage thresholds (e.g. 80% statements/branches) in Vitest configuration for core packages (`@katlux/providers` and `@katlux/toolkit`).
4. **Fix Skill References**:
   - Correct references in `SKILL.md` to point to `publish.mjs`.
5. **Add Showcase Pages for v0.3.0 Epics**:
   - Create showcase demo pages illustrating key pinning, migration/re-encryption workflows, and multi-KID blind index encrypted queries.
