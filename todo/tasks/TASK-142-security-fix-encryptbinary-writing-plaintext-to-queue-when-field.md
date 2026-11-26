# [TASK-142] SECURITY: Fix encryptBinary writing plaintext to queue when field-level encryption is configured

- **Status**: `[x] CLOSED`
- **Priority**: `P1 (High)`
- **Target Milestone**: `v0.5.0-opensource`
- **Component / Package**: providers
- **Assignee**: Unassigned
- **Created At**: 2026-11-26T01:45:37.255Z
- **Updated**: 2026-11-26
- **Closed At**: 2026-11-26T18:50:09.327Z

---

## 1. Objective

`encryptBinary` writes plaintext to the offline/request queue when field-level encryption is configured (remaining artifact from the Nov 10 critique).

Specifically, `FormData` / binary file bodies are passed through field-level encryption; because no fields match the configured field list, the body is left unencrypted and wrapped in `__katlux_encrypted_binary_payload`. In testing, the browser storage contained the raw base64 file content and form values, while the request succeeded—making the bug silent.

---

## 2. Scope & Requirements

`RequestProvider/requestHelpers/requestExecutionHelpers.ts:59-67`, `AEncryptionProvider.ts:587-593`

---

## 3. Acceptance Criteria

- [x] Ignore the field-level encryption field list when encrypting queued binary bodies.
- [x] Verify that the encryptBinary output is genuinely an encrypted envelope before wrapping/queuing, failing closed if not.
