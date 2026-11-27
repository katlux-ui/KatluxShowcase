# [TASK-154] Remove unused legacy unframed token type and enforce token versioning on re-indexing

- **Status**: `[x] CLOSED`
- **Priority**: `P1 (High)`
- **Target Milestone**: `v0.5.0-opensource`
- **Component / Package**: `@katlux/providers` (`packages/katlux-providers/**`)
- **Type**: `Bugfix`
- **Assignee**: Unassigned
- **Created At**: 2026-11-26T01:48:00.596Z
- **Updated**: 2026-11-27
- **Closed At**: 2026-11-27T01:58:37.568Z

---

## 1. Objective

In `keyManager/keySignatures.ts:33`, token versioning during re-indexing is optional and an unimplemented "legacy unframed" format exists in TypeScript types. Remove the unused legacy unframed type cleanly (pre-opensource: do not add weaker legacy formats) and enforce explicit token versioning during re-indexing.

---

## 2. Scope & Requirements

- keyManager/keySignatures.ts (line 33) and re-indexing token version enforcement

---

## 3. Notes

Pre-opensource decision (Security #1): Do NOT implement the weaker legacy-unframed token format; delete the unused type cleanly and enforce explicit token versioning on re-indexing.

---

## 4. Notes

Elevated from `post-opensource` to `v0.5.0-opensource` (Wave 4) so the unused legacy unframed token type is removed cleanly before open-source release locks public TypeScript types.

---

## 5. Acceptance Criteria

- [x] Token versioning during re-indexing is properly handled/enforced rather than silently invalidating older tokens on format changes.
- [x] The legacy unframed format defined in `keyManager/keySignatures.ts:33` is either implemented for backward-compatible verification/migration or explicitly removed/handled with a clear migration path.
- [x] Unit tests cover token version transitions and legacy unframed format handling.
- [x] `npm run ai:check` and `npm run ai:test` pass.
