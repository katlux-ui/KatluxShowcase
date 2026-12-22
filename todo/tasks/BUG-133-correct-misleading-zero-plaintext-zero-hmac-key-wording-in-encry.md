# [BUG-133] Correct misleading zero-plaintext / zero-HMAC-key wording in encrypted datatable demo

- **Status**: `[x] CLOSED`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `v0.6.0-alpha`
- **Component / Package**: `apps/showcase` encrypted datatable demo (`apps/showcase/pages/components/datatable.vue`, `apps/showcase/server/api/encryptedDataList.get.ts`)
- **Type**: `Bugfix`
- **Assignee**: Unassigned
- **Created At**: 2026-12-21T22:41:44.496Z
- **Updated**: 2026-12-22
- **Closed At**: 2026-12-22T22:24:04.060Z

---

## 1. Objective

The comment above the handler in `encryptedDataList.get.ts` claims the endpoint holds "zero plaintext records and zero HMAC keys". In reality the server keeps the demo HMAC key and passphrase in memory (to build the fixture's blind indices and ciphertexts), and `/api/demoCryptoSession` hands both to any caller. The demo is therefore not zero-knowledge. The page heading "Zero Database Plaintext" is only true in an "at rest" sense and does not tell readers that the demo keys are public.

---

## 2. Scope & Requirements

- Fix the doc comment in `encryptedDataList.get.ts` (and related comments in `encryptedDatatableFixture.ts` / `demoCryptoSession.get.ts` if inconsistent) so it states the server holds the demo keys and that they are served publicly.
- Reword the "Zero Database Plaintext" heading/copy in `datatable.vue` to scope it to "at rest" and state that the demo keys are public sandbox keys, not a production key-management pattern.
- Check `DemoCryptoNotice` and other showcase docs/MCP manifests/skills for the same claim and align them.

---

## 3. Acceptance Criteria

- [x] No comment or page text claims the server holds zero HMAC keys or is zero-knowledge.
- [x] Page copy clearly says plaintext is absent at rest and that demo keys are publicly served.
- [x] Affected showcase pages, MCP manifests (rebuilt) and skills are synced; tests pass.
