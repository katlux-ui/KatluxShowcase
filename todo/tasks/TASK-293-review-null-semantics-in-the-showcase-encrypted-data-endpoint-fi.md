# [TASK-293] Review null semantics in the showcase encrypted data endpoint filter evaluator

- **Status**: `[ ] TODO`
- **Priority**: `P3 (Low)`
- **Target Milestone**: `post-opensource`
- **Component / Package**: showcase server (`apps/showcase/server/api/encryptedDataList.get.ts`)
- **Type**: `Verification`
- **Related Tasks**: None
- **Assignee**: Unassigned
- **Created At**: 2026-12-22T11:25:58.506Z
- **Updated**: 2026-12-25

---

## 1. Objective

The showcase server's `evaluateBlindIndexLeaf` / `evaluateBlindIndexFilter` were not reviewed for null semantics. The demo server stands in for a real database, so it must match plaintext behavior for `== null`, `!= null` and `in`/`nin` with null.

---

## 2. Scope & Requirements

- Review the null branches of `evaluateBlindIndexLeaf` and `evaluateBlindIndexFilter`.
- Add tests for each null case in the endpoint spec.
- IMPORTANT: if any usage changes, the documentation pages, MCP manifests (rebuild the generated data with the manifests build script) and skill files MUST be updated accordingly.

---

## 3. Notes

Wave 2 (post-opensource): target before the main Jan 5–7 public announcement, after soft launch. Normalized milestone from 'post opensource'.

---

## 4. Acceptance Criteria

- [ ] Server filter evaluation returns the same rows as plaintext null semantics for ==, !=, in, nin with null.
- [ ] Tests cover each null case.
- [ ] If the demo's documented usage changes: showcase docs, MCP manifests (rebuilt) and skill files are updated.
