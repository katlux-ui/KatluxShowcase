# [TASK-252-05] Open-source readiness: documented and tested encryption migration across Katlux versions

- **Status**: `[x] CLOSED`
- **Priority**: `P1 (High)`
- **Target Milestone**: `pre-opensource`
- **Component / Package**: `@katlux/providers` encryption and showcase docs
- **Type**: `Feature`
- **Parent Task**: `TASK-252`
- **Related Tasks**: None
- **Assignee**: Unassigned
- **Created At**: 2026-12-13T21:26:11.393Z
- **Updated**: 2026-12-22
- **Closed At**: 2026-12-19T22:46:59.758Z

---

## 1. Objective

The encryption format is not frozen and may change between alpha releases. Users upgrading Katlux must always have a supported, documented and tested way to migrate their existing encrypted data.

---

## 2. Scope & Requirements

- Document the policy: format may change between alpha releases and a migration path is provided for each change (SECURITY.md, providers README, showcase encryption pages).
- Ensure the stored envelope carries what is needed to decrypt and migrate older data: algorithm, key id, KDF parameters (such as PBKDF2 iterations), AAD scheme, blind-index token version.
- Maintain and test `reencryptDataset` / `reencryptBatch` with fixtures of previous-alpha ciphertexts, covering dry-run, resume cursor, conflict handling and blind-index re-tokenization.
- Add a 'Migrating encrypted data between Katlux versions' guide and a changelog convention flagging releases that change the encrypted data format.
- Sync MCP manifests and skills after documentation changes.

---

## 3. Acceptance Criteria

- [x] Migration policy documented in SECURITY.md, providers README and showcase
- [x] Envelope metadata sufficient to decrypt and migrate older data, verified by tests
- [x] Migration tests with previous-alpha fixtures pass, including blind-index re-tokenization
- [x] Migration guide published and changelog convention documented
- [x] MCP manifests and skills synced
