# [DEBT-063] Break CKeyManager and keyRekeying circular import

- **Status**: `[ ] TODO`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `post-opensource`
- **Component / Package**: `@katlux/providers` (`packages/katlux-providers/services/EncryptionProvider/**`)
- **Type**: `Refactor`
- **Related Tasks**: None
- **Assignee**: Unassigned
- **Created At**: 2026-12-21T23:02:23.777Z
- **Updated**: 2026-12-25

---

## 1. Objective

A circular import is reported: `CKeyManager.ts` -> `keyManager/index.ts` -> `keyRekeying.ts` -> `CKeyManager.ts`. It risks initialisation-order bugs.

---

## 2. Scope & Requirements

- Break the cycle by importing concrete modules instead of the barrel, or by extracting shared types.
- Make no behavior or public API changes.

---

## 3. Notes

Deferred in post-opensource (normalized milestone from 'post opensource').

---

## 4. Acceptance Criteria

- [ ] `katlux_inspect_project` reports no circular import warning for CKeyManager, keyManager/index and keyRekeying.
- [ ] All existing tests pass unmodified.
- [ ] `npm run ai:check` passes.
