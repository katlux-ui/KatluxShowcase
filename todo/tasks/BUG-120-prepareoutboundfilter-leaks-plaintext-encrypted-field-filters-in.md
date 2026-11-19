# [BUG-120] prepareOutboundFilter leaks plaintext encrypted-field filters in default non-strict mode

- **Status**: `[x] CLOSED`
- **Priority**: `P0 (Critical)`
- **Target Milestone**: `v0.4.0-alpha`
- **Component / Package**: @katlux/providers
- **Type**: `Bugfix / Security`
- **Assignee**: Unassigned
- **Updated**: 2026-11-19

---

## 1. Objective

When `encryption: { enabled: true, key: '...', fields: ['ssn'] }` is configured without `strict: true` and without `hmacKey`/`blindIndexFields`/`trigramFields`/`rangeBuckets`, `buildEncryptedFilterRewriteOptions` returns `null`, and `prepareOutboundFilter` (`packages/katlux-providers/services/DataProvider/outboundFilter.ts:151-162`) logs a warning and returns the plaintext `filter`, leaking the plaintext value in the URL query string.

---

## 2. Scope & Requirements

- Make `prepareOutboundFilter` fail closed by default when a filter targets an encrypted field without searchable encryption configuration (unless `allowPlaintextServerFilter: true` is explicitly set).

---

## 3. Acceptance Criteria

- [x] In `prepareOutboundFilter` (`packages/katlux-providers/services/DataProvider/outboundFilter.ts:151-162`), fail closed (throw `ERR_ENCRYPTED_FILTER_PLAINTEXT_LEAK`) by default whenever a filter references a configured encrypted field (`encryption.enabled === true`) and no searchable encryption rewrite configuration is available, unless an explicit opt-in flag (e.g. `allowPlaintextServerFilter: true`) is configured.
- [x] Add unit tests verifying non-strict encrypted server providers refuse to send plaintext filters on encrypted fields in query strings by default, while allowing them when `allowPlaintextServerFilter: true` is explicitly configured.
