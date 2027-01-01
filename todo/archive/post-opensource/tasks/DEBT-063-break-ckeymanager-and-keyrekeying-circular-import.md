# [DEBT-063] Break CKeyManager and keyRekeying circular import

- **Status**: `[x] CLOSED`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `post-opensource`
- **Component / Package**: `@katlux/providers` (`packages/katlux-providers/services/EncryptionProvider/**`)
- **Type**: `Refactor`
- **Related Tasks**: None
- **Assignee**: Unassigned
- **Created At**: 2026-12-21T23:02:23.777Z
- **Updated**: 2026-12-30
- **Closed At**: 2026-12-30T22:42:26.898Z

---

## 1. Objective

A circular import is reported: `CKeyManager.ts` -> `keyManager/index.ts` -> `keyRekeying.ts` -> `CKeyManager.ts`. It risks initialisation-order bugs.

---

## 2. Scope & Requirements

- Break the cycle by importing concrete modules instead of the barrel, or by extracting shared types.
- Make no behavior or public API changes.

---

## 3. Notes

Broke the circular import (`CKeyManager.ts -> keyManager/index.ts -> keyRekeying.ts -> CKeyManager.ts`) by removing the `CKeyManager` import from `keyManager/keyRekeying.ts`, introducing internal `*WithDeps` helpers (`encryptPayloadWithDeps`, `decryptPayloadWithDeps`, `rekeyEncryptedPayloadWithDeps`, `rekeyUserKeypairWithDeps`) that accept injected hook dependencies, keeping explicit named public exports in `keyManager/index.ts`, and having `CKeyManager` import the internal helpers directly from `./keyManager/keyRekeying` passing `CKeyManager` as `deps` (preserving all spy hooks and public API signatures with zero behavior changes).

Verification:
- `katlux_inspect_project` (`scope: "slice"`, `target: "keyRekeying"` & `target: "keyManager/index"` & `scope: "overview"`): no circular import warning for `CKeyManager`, `keyManager/index`, or `keyRekeying` (workspace circular imports reduced from 5 to 4).
- `npm run ai:check`: passed across all 13 monorepo targets (0 errors).
- `npm run ai:test`: 541 passed (541) | 4022 passed (4022), all unmodified.
- Docs/MCP/Skills sync checked: no public API or behavior changes; `.agents/skills/katlux-providers/providers/encryption-key-management.md` remains accurate.

---

## 4. Acceptance Criteria

- [x] `katlux_inspect_project` reports no circular import warning for CKeyManager, keyManager/index and keyRekeying.
- [x] All existing tests pass unmodified.
- [x] `npm run ai:check` passes.
