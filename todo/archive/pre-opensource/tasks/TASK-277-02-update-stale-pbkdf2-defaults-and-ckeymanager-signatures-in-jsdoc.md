# [TASK-277-02] Update stale PBKDF2 defaults and CKeyManager signatures in JSDocs and showcase pages

- **Status**: `[x] CLOSED`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `pre-opensource`
- **Component / Package**: `@katlux/providers` JSDocs & `apps/showcase` pages
- **Type**: `Documentation`
- **Parent Task**: `TASK-277`
- **Assignee**: Unassigned
- **Created At**: 2026-12-19T15:56:13.638Z
- **Updated**: 2026-12-24
- **Closed At**: 2026-12-24T02:31:50.695Z

---

## 1. Objective

Provider TypeScript JSDocs and Showcase documentation pages still carry stale PBKDF2 defaults and outdated `CKeyManager` signatures:
- `packages/katlux-providers/services/types/encryption/keyring.ts` (L166): JSDoc states PBKDF2 defaults to `310,000` iterations (code default is `600,000`).
- `packages/katlux-providers/services/types/encryption/search.ts` (L392): JSDoc states PBKDF2 defaults to `310,000` iterations (code default is `600,000`).
- `apps/showcase/pages/components/datatable.vue` (L78): states default is `310,000` for browser E2EE.
- `apps/showcase/pages/providers/classes/CKeyManager.vue`: outdated signatures for `generateAccountDataKey` (L95), `rewrapAccountKeyForUser` (L170), and `verifyGrant` (L239).

---

## 2. Scope & Requirements

- Update JSDoc comments in `packages/katlux-providers/services/types/encryption/keyring.ts` and `search.ts`.
- Update PBKDF2 default copy in `apps/showcase/pages/components/datatable.vue`.
- Update method signatures in `apps/showcase/pages/providers/classes/CKeyManager.vue` to match `CKeyManager.ts`.

---

## 3. Notes

Updated stale PBKDF2 default documentation (`310,000` -> `600,000`, matching `DEFAULT_PBKDF2_ITERATIONS = 600_000` in `cryptoUtils.ts`) in `packages/katlux-providers/services/types/encryption/keyring.ts` (L166), `packages/katlux-providers/services/types/encryption/search.ts` (L392), and `apps/showcase/pages/components/datatable.vue` (L78). Updated `CKeyManager` signatures in `apps/showcase/pages/providers/classes/CKeyManager.vue` for `generateAccountDataKey` (plus matching description for 128/192/256-bit default 256-bit length), `rewrapAccountKeyForUser`, and `verifyGrant` to match `CKeyManager.ts`. Verified via `npm run ai:check` (passed across all 13 monorepo targets, 0 errors). Documentation-only changes; no executable runtime code changed, so unit/E2E suites were not re-run. MCP manifest updates remain scoped to sibling task `TASK-277-01`. Skill file `.agents/skills/katlux-providers/providers/encryption-key-management.md` L121 only references legacy `310,000`-iteration fallback not being supported and remains accurate.

---

## 4. Acceptance Criteria

- [x] JSDocs in keyring.ts and search.ts update stale 310,000 PBKDF2 default references to 600,000
- [x] apps/showcase/pages/components/datatable.vue updates stale 310,000 PBKDF2 default text to 600,000
- [x] apps/showcase/pages/providers/classes/CKeyManager.vue updates signatures for generateAccountDataKey, rewrapAccountKeyForUser, and verifyGrant to match CKeyManager.ts
- [x] npm run ai:check passes cleanly
