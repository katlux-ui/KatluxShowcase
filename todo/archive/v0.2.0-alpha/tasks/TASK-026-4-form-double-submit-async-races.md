# [TASK-026-04] Form Double Submit & Async Race Condition Tests

- **Status**: `[x] CLOSED`
- **Priority**: `P1 (High)`
- **Target Milestone**: `Next Release`
- **Component / Package**: `@katlux/toolkit` (`useKatluxForm`)
- **Parent Task**: `TASK-026`
- **Related Tasks**: `[BUG-012]`, `[BUG-013]`
- **Assignee**: Antigravity

---

## 1. Objective

Prove concurrency protection, race condition resilience, and proper error handling in `useKatluxForm` (`handleSubmit`, `reset`, async validation, unmounting).

---

## 2. Scope & Requirements

_Implementation scope pending definition._

---

## 3. Target Test Files

- `tests/toolkit/useKatluxForm.races.test.ts`

---

## 4. Test Cases

- [x] **Double click**: Calling `submit()` twice synchronously with slow `onValid` (200ms) invokes `onValid` exactly once.
- [x] **Double click via DOM**: Two rapid click events on a real `KButton type="submit"` inside `<form @submit="submit">` invokes `onValid` once, button is disabled during submit.
- [x] **Two separate `handleSubmit()` closures** on the same form share the submitting guard.
- [x] **Reset during in-flight submit**: `reset()` called while `onValid` is awaiting must not allow late completion to corrupt reset state.
- [x] **Values edited during async validation**: Editing values mid-validation does not allow stale validation results to overwrite fresh errors.
- [x] **`onValid` throws**: `isSubmitting` resets to `false`, error propagates, subsequent submit succeeds.
- [x] **Unmount during submit**: Unmounting while `onValid` is pending produces no unmounted state warnings or unhandled rejections.
- [x] **`validate()` race**: Out-of-order async field validations ensure the latest call always wins.

---

## 5. Resolution Details

1. **Submission Sequencing & Generation Tracking**:
   - Added `submitSeq` generation counter alongside `validationSeq` in `useKatluxForm.ts`.
   - In `handleSubmit`, each submission captures a `currentSubmitId = ++submitSeq` and takes an immutable snapshot of values (`snapshotValues = deepClone(values)`).
   - In `reset()`, incremented `submitSeq++` and `validationSeq++`, invalidating all in-flight submissions and in-flight validations.
   - When a submission completes, its `finally` block only clears `isSubmitting` if `currentSubmitId === submitSeq`. This ensures a late-resolving prior submission does not prematurely clear `isSubmitting` for an active subsequent submission.
2. **Stale Async Validation Protection**:
   - If values are modified mid-validation, `handleSubmit` checks if field values were edited away from `snapshotValues`. Any stale errors for modified fields are suppressed and will not overwrite the user's fresh inputs or fresh errors.
3. **Comprehensive Race & Concurrency Test Suite**:
   - Created `tests/toolkit/useKatluxForm.races.test.ts` with 8 concrete test cases asserting concurrency locks, DOM integration with real `KButton`, closure isolation, in-flight reset protection, error propagation, unmount safety, and out-of-order validation discarding.
   - Guarded tests with `expect(consoleErrorSpy).not.toHaveBeenCalled()` and `expect(consoleWarnSpy).not.toHaveBeenCalled()`.
4. **Verification**:
   - `tests/toolkit/useKatluxForm.races.test.ts`: 8 / 8 tests passed (100% green).
   - Full toolkit test suite: 19 / 19 files passed, 105 / 105 tests green.
   - `npm run typecheck` and `npm run typecheck:providers`: passed with 0 errors.

---

## 6. Acceptance Criteria

- [x] Tests verify actual timing and concurrency semantics.
- [x] Any uncovered race condition is filed as a new `BUG-xxx`.
- [x] Zero unhandled rejections or console errors.
