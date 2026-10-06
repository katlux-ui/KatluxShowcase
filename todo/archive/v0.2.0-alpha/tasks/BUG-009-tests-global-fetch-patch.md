# [BUG-009] Global $fetch Patching Returns {rows:[]} in Tests

- **Status**: `[x] COMPLETED`
- **Priority**: `P3 (Medium)`
- **Target Milestone**: `Next Release`
- **Component / Package**: `Tests` / `setup.ts`
- **Assignee**: Antigravity

---

## Description
In `tests/setup.ts`, the global `$fetch` function is mocked to universally resolve to `{ rows: [], rowCount: 0, success: true, data: [] }`.
This hardcoded patch masks actual network logic in the DataProviders and makes it impossible for tests to assert specific API payloads, error codes, or differing responses. A significant portion of BDD tests currently cannot verify real network behavior because of this generic intercept.

---

## Proposed Fix
- [x] Remove the broad mock from `tests/setup.ts` or make it highly permissive.
- [x] Implement local component-level `$fetch` intercepts using Vitest `vi.stubGlobal` so each test can define its own network response.

---

## Technical Notes
- Removing this mock will likely break existing tests that rely on the auto-resolved empty rows. These tests will need to be refactored concurrently.
