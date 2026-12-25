# [TASK-252] Umbrella: Open-source readiness gate (everything to verify before going public)

- **Status**: `[x] CLOSED`
- **Priority**: `P1 (High)`
- **Target Milestone**: `pre-opensource`
- **Component / Package**: Repository-wide umbrella
- **Type**: `Release`
- **Related Tasks**: None
- **Assignee**: Unassigned
- **Created At**: 2026-12-13T21:25:48.128Z
- **Updated**: 2026-12-23
- **Closed At**: 2026-12-23T22:10:11.797Z

---

## 1. Objective

Katlux is in alpha and the repository will be made public (open source) soon. We will NOT go open source until every item of this gate is complete. This umbrella tracks everything that must be verified before going public: markdown documentation review, secret/history/privacy scans, dependency and licence audits, npm and GitHub hygiene, pending security fixes, encryption migration support, and final release verification.

Encryption policy decision: the encryption format is NOT frozen and may change between alpha releases. In exchange, `@katlux/providers` must always ship a documented, tested migration path (`reencryptDataset`, `reencryptBatch`, key rotation, blind-index re-tokenization) so users upgrading Katlux can migrate their existing encrypted data.

---

## 2. Scope & Requirements

- Coordinate the six subtasks (documentation, scans, supply chain, security, encryption migration, release/launch).
- Work on subtasks over time; close this umbrella only after all subtasks are closed and the owner signs off.

---

## 3. Notes

Long-running gate task. Keep it open and tick criteria as subtasks close. Do not open-source the repository before every criterion is checked. Encryption is intentionally not frozen; the commitment is a maintained migration path.

---

## 4. Subtasks

- [x] **TASK-252-01**: Open-source readiness: review all markdown docs and add community files (`[x] CLOSED`)
- [x] **TASK-252-02**: Open-source readiness: secret, history and privacy scans and public-content decisions (`[x] CLOSED`)
- [x] **TASK-252-03**: Open-source readiness: dependency, licence, npm and GitHub supply-chain checks (`[x] CLOSED`)
- [x] **TASK-252-04**: Open-source readiness: land or defer open security tasks and re-run security review (`[x] CLOSED`)
- [x] **TASK-252-05**: Open-source readiness: documented and tested encryption migration across Katlux versions (`[x] CLOSED`)
- [x] **TASK-252-06**: Open-source readiness: clean-clone verification, release dry-run and launch sign-off (`[x] CLOSED`)

---

## 5. Acceptance Criteria

- [x] Documentation and community files subtask complete
- [x] Secret, history and privacy scans subtask complete
- [x] Dependency, licence, npm and GitHub supply-chain subtask complete
- [x] Pre-launch security fixes subtask complete
- [x] Encryption migration support subtask complete
- [x] Build, release verification and launch sign-off subtask complete
