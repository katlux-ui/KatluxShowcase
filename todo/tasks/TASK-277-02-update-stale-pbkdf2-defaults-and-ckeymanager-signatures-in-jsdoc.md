# [TASK-277-02] Update stale PBKDF2 defaults and CKeyManager signatures in JSDocs and showcase pages

- **Status**: `[ ] TODO`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `pre-opensource`
- **Component / Package**: `@katlux/providers` JSDocs & `apps/showcase` pages
- **Type**: `Documentation`
- **Assignee**: Unassigned
- **Created At**: 2026-12-19T15:56:13.638Z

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

## 3. Acceptance Criteria

- [ ] JSDocs in keyring.ts and search.ts update stale 310,000 PBKDF2 default references to 600,000
- [ ] apps/showcase/pages/components/datatable.vue updates stale 310,000 PBKDF2 default text to 600,000
- [ ] apps/showcase/pages/providers/classes/CKeyManager.vue updates signatures for generateAccountDataKey, rewrapAccountKeyForUser, and verifyGrant to match CKeyManager.ts
- [ ] npm run ai:check passes cleanly
