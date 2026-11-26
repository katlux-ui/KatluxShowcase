# [TASK-199] Fix migration tool regenerating unbound envelopes

- **Status**: `[ ] TODO`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `post-opensource`
- **Assignee**: Unassigned
- **Created At**: 2026-11-26T02:01:26.934Z
- **Updated**: 2026-11-26

---

## 1. Objective

Evaluation finding (partially/open): In the migration tool, unbound envelopes are being regenerated/re-encrypted without proper binding.

Ensure the migration tool preserves or enforces envelope binding (e.g., AAD / context / key binding) when migrating/re-encrypting records rather than producing unbound envelopes.

---

## 2. Scope & Requirements

packages/providers (encryption migration tool)

---

## 3. Acceptance Criteria

- [ ] Migration tool preserves or enforces envelope binding (AAD/context/key) instead of regenerating unbound envelopes
- [ ] Unit tests verify migrated envelopes remain properly bound
