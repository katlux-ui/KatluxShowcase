# [TASK-292] Audit null filter rewriting (== null, != null, in/nin with null) in rewriteEncryptedFilters

- **Status**: `[ ] TODO`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `post-opensource`
- **Component / Package**: `@katlux/providers` (`packages/katlux-providers/services/EncryptionProvider/**`)
- **Type**: `Verification`
- **Related Tasks**: None
- **Assignee**: Unassigned
- **Created At**: 2026-12-22T11:25:58.329Z
- **Updated**: 2026-12-25

---

## 1. Objective

Tests indicate `== null` and `!= null` on blind-indexed fields are rewritten to explicit null equality on the index column instead of an empty `IN []` / `NOT IN []` (earlier behavior returned an empty set for `== null` and all rows for `!= null`). This was confirmed only by reading tests, not the implementation, and the suite was not run for it.

---

## 2. Scope & Requirements

- Read the null-handling branches in `rewriteEncryptedFilters` for flat, direct-descriptor, negated and compound (and/or/nand/nor) filters, including trigram and range-bucket fields.
- Check the write path stores null index values for null plaintext.
- Add tests for any uncovered branch; do not weaken existing tests.
- IMPORTANT: if any usage or behavior changes, the documentation pages, MCP manifests (rebuild the generated data with the manifests build script) and skill files MUST be updated accordingly.

---

## 3. Notes

Wave 2 (post-opensource): target before the main Jan 5–7 public announcement, after soft launch. Normalized milestone from 'post opensource'.

---

## 4. Acceptance Criteria

- [ ] Implementation audited and findings recorded in the task notes.
- [ ] Tests cover null handling for blind-index, trigram and range-bucket fields, including negation and compound filters.
- [ ] Rows with a null plaintext store a null index value on write.
- [ ] If usage or behavior changes: showcase docs, MCP manifests (rebuilt) and skill files are updated.
