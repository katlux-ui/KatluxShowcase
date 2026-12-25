# [TASK-029] Epic: Rogue-Admin Hardening & Cryptographic Defenses (Security Audit Feedback)

- **Status**: `[ ] TODO`
- **Priority**: `P1 (High)`
- **Target Milestone**: `v0.3.0-alpha`
- **Component / Package**: `@katlux/providers` (`EncryptionProvider`, `DataProvider`, `CKeyManager`)
- **Assignee**: Unassigned

---

## 1. Objective

Based on security audit review and threat modeling for zero-trust applications, this epic addresses cryptographic threat models involving untrusted backend administrators, database-level tampering, ciphertext replay/swapping, algorithm downgrade attacks, and unauthenticated key distribution.

The initiative is decomposed into six focused, atomic subtasks covering context-bound AEAD, strict decryption verification, keyring management, zero-leak key rewrapping, digital signatures with canonical JSON, and domain-separated key derivation:

| Subtask | Title | Rogue-Admin Threat Closed | Priority | Spec File |
| :--- | :--- | :--- | :--- | :--- |
| **`[TASK-029-1]`** | Context-Bound AEAD & Dynamic AAD (`aadFields`, `aad` callback) | Moving child rows across parents, changing plaintext metadata flags, mixing ciphertext versions | `P1 (Required)` | [TASK-029-1](./TASK-029-1-aad-context-binding-extensions.md) - **Done** |
| **`[TASK-029-2]`** | Strict Decryption Mode, Whitelisting & Error Reporting | Plaintext injection into encrypted fields, algorithm downgrade attacks, UI crashes on tampered rows | `P1 (Required)` | [TASK-029-2](./TASK-029-2-strict-decryption-algorithm-whitelisting.md) - **Done** |
| **`[TASK-029-3]`** | Built-in Keyring & Multi-Key Rotation Manager | Ad-hoc key adapters, untrusted `kid` injection, lack of seamless key retirement/rotation | `P2 (Recommended)` | [TASK-029-3](./TASK-029-3-builtin-keyring-key-rotation.md) - **Done** |
| **`[TASK-029-4]`** | Atomic Account Key Re-wrapping (`rewrapAccountKeyForUser`) | Exposure of raw extractable master keys to client application memory during user grant creation | `P2 (Recommended)` | [TASK-029-4](./TASK-029-4-atomic-account-key-rewrapping.md) - **Done** |
| **`[TASK-029-5]`** | Signing Helpers, Canonical JSON (JCS) & Access Grants | Malicious key substitution, untrusted role-grant tampering, non-deterministic JSON signature flaws | `P3 (Optional)` | [TASK-029-5](./TASK-029-5-signing-helpers-canonical-json-grants.md) - **Done** |
| **`[TASK-029-6]`** | Domain-Separated Key Derivation (`deriveAuthAndEncryptionKeys`) | Key reuse vulnerabilities between authentication challenges (SRP/proof) and data encryption | `P3 (Optional)` | [TASK-029-6](./TASK-029-6-domain-separated-key-derivation.md) - **Done** |

---

## 2. Scope & Requirements

_Implementation scope pending definition._

---

## 3. Overarching Acceptance Criteria

- [x] All subtasks provide unit and integration tests with deterministic security assertions (no tautologies).
- [x] At least one mutation test per security capability (tampering with AAD, injecting plain string, modifying algorithm tag fails cleanly).
- [x] TypeScript compilation succeeds with zero errors across the monorepo (`npx tsc -p packages/katlux-providers/tsconfig.json --noEmit`).
- [x] Full existing test suite passes without regressions (`npx vitest run packages/katlux-providers`).
- [x] Update `.agents/skills/katlux-providers/SKILL.md` to reflect all newly added encryption options, composables, and security guarantees.

---

## 4. Verification Commands

```bash
npx vitest run packages/katlux-providers/services/EncryptionProvider
npx vitest run packages/katlux-providers/services/DataProvider
npx tsc -p packages/katlux-providers/tsconfig.json --noEmit
```

---

## 5. Subtasks

- [ ] **TASK-029-01**: Context-Bound AEAD & Dynamic AAD Extensions (`aadFields`, `aad` callback) (`[ ] TODO`)
- [ ] **TASK-029-02**: Strict Decryption Mode, Algorithm Whitelisting & Per-Field Error Reporting (`[ ] TODO`)
- [ ] **TASK-029-03**: Built-in Keyring & Multi-Key Rotation Manager (`keys`, `activeKid`, `allowedKids`) (`[ ] TODO`)
- [ ] **TASK-029-04**: Atomic Account Key Re-wrapping Helper (`CKeyManager.rewrapAccountKeyForUser`) (`[ ] TODO`)
- [ ] **TASK-029-05**: Signing Helpers, Canonical JSON (JCS) & Access Grant Verification (`[ ] TODO`)
- [ ] **TASK-029-06**: Domain-Separated Key Derivation Helper (`CKeyManager.deriveAuthAndEncryptionKeys`) (`[ ] TODO`)

---

## 6. Acceptance Criteria

- [x] All subtasks provide unit and integration tests with deterministic security assertions (no tautologies).
- [x] At least one mutation test per security capability (tampering with AAD, injecting plain string, modifying algorithm tag fails cleanly).
- [x] TypeScript compilation succeeds with zero errors across the monorepo (`npx tsc -p packages/katlux-providers/tsconfig.json --noEmit`).
- [x] Full existing test suite passes without regressions (`npx vitest run packages/katlux-providers`).
- [x] Update `.agents/skills/katlux-providers/SKILL.md` to reflect all newly added encryption options, composables, and security guarantees.
