# [BUG-002] Tenant Keys (ADEK) are extractable: true by default

- **Status**: `[x] COMPLETED`
- **Priority**: `P1 (Critical)`
- **Target Milestone**: `Next Release`
- **Component / Package**: `@katlux/providers` / `CKeyManager`
- **Assignee**: Antigravity

---

## Description
`CKeyManager` hardcodes `extractable: true` across its generation and import methods. 
Specifically, `generateAccountDataKey()` passes `true`, and `unwrapAccountKeyForUser()` explicitly hardcodes `true` when importing the unwrapped key.
In a multi-user SaaS architecture, this leaves the tenant-wide Account Data Encryption Key (ADEK) exposed in memory. A single XSS vulnerability could allow an attacker to extract this key and decrypt all tenant data.

---

## Proposed Fix
- [x] Change defaults to `extractable: false` when generating or unwrapping the Account Data Key. 
- [x] Keys intended for wrapping should be securely wrapped/unwrapped using `wrapKey`/`unwrapKey` without ever being exportable to the raw JavaScript environment.

---

## Technical Notes
- Ensure that preventing key extraction does not break the workflow where ADEKs are subsequently used to encrypt/decrypt individual fields via `subtle.encrypt`.
