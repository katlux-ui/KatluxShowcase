# [TASK-146] Align encryption-*.md documentation with actual provider implementation

- **Status**: `[~] IN PROGRESS`
- **Priority**: `P1 (High)`
- **Target Milestone**: `v0.5.0-opensource`
- **Component / Package**: docs
- **Assignee**: Unassigned
- **Created At**: 2026-11-26T01:45:40.021Z
- **Updated**: 2026-11-26

---

## 1. Objective

The encryption documentation in `.agents/skills/katlux-providers/providers/encryption-*.md` diverges from the actual implementation in several places:
1. Default iteration count is documented as `310,000` in four places (code uses `600,000`).
2. Iteration cap is documented as `350,000` (code uses `1,000,000` and throws an error above it).
3. `baseAad`, `aadFields`, and `recordId` are shown as constructor options, which they are not.
4. Key management and key pinning examples have incorrect function/method signatures.
5. Stream cipher documentation describes the saltless v1 format, whereas the code writes v2.
6. The threat model states "index key defaults to data key", whereas the code forbids this.

---

## 2. Scope & Requirements

`.agents/skills/katlux-providers/providers/encryption-*.md`

---

## 3. Notes

Includes TASK-155 item 7 doc security warning fix.

---

## 4. Notes

Wave 4 (Priority 3 — Downstream AI Token Reduction & Docs Sync): Alongside aligning iteration counts (600,000 / 1,000,000 ceiling), constructor examples, v2 stream framing, and removing unsafe SSN/phone blind-index claims, deprecate/consolidate duplicate option aliases (`kid`/`keyId`, `version`/`tokenVersion`, `rangeBuckets`/`shadowBuckets`, `keys`/`keyring`, `publicKey`/`recipientPublicKey`) and promote `createEncryptionProvider(options)` so downstream AI agents see one canonical API surface.

---

## 5. Notes

All 6 documentation alignment criteria completed and verified against implementation. `npm run ai:check` passed (0 errors across all 13 monorepo targets) and `npm run ai:test -- packages/katlux-providers` passed (188 files, 1588 tests). Left `[~] IN PROGRESS` because unfiltered `npm run ai:test` / `npx vitest run` has unrelated pre-existing failures in `tests/pages/BUG-079-demo-crypto-and-ssr-hydration.test.ts` and `packages/katlux-mcp-core/tests/inspectProject.vueAndI18n.spec.ts` (plus a 5s timeout in `builtin-keyring.spec.ts` under full parallel load that passes in `packages/katlux-providers`).

---

## 6. Acceptance Criteria

- [x] Update default iterations (600,000) and cap (1,000,000, error above) across all encryption-*.md files.
- [x] Fix constructor option examples (baseAad, aadFields, recordId).
- [x] Fix key management and pinning example signatures.
- [x] Update stream documentation to reflect v2 format.
- [x] Update threat model regarding index key vs. data key.
- [x] Remove claims in searchable encryption documentation that national ID numbers and phone numbers are "high-entropy, safe" for blind indexing (from TASK-155 item 7).
