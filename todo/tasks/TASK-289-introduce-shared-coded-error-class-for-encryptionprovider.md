# [TASK-289] Introduce shared coded error class for EncryptionProvider

- **Status**: `[ ] TODO`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `post-opensource`
- **Component / Package**: `@katlux/providers` (`packages/katlux-providers/services/EncryptionProvider/**`)
- **Type**: `Refactor`
- **Related Tasks**: None
- **Assignee**: Unassigned
- **Created At**: 2026-12-21T23:02:15.943Z
- **Updated**: 2026-12-25

---

## 1. Objective

Coded errors are built ad hoc as `Error` objects with a `.code` property added. `keySignatures.ts` does this inline and `reencryptField.ts` has its own private `createCodedError` and `ICodedError`. This duplicates code and gives callers no `instanceof` check or typed `code`.

---

## 2. Scope & Requirements

- Add a single exported error class (for example `CKeyManagerError`) with a typed `code` union.
- Replace inline coded errors in `keySignatures.ts` and `createCodedError` in `reencryptField.ts`, keeping existing messages and codes unchanged.
- Export the class from the package public API.

---

## 3. Notes

Deferred in post-opensource (normalized milestone from 'post opensource').

---

## 4. Acceptance Criteria

- [ ] No duplicated coded-error helpers remain in EncryptionProvider.
- [ ] Existing error codes and messages are unchanged and all existing tests pass unmodified.
- [ ] Tests cover `instanceof` and `code` for at least the framing and re-index errors.
- [ ] Docs, MCP manifests and skill files are updated.
