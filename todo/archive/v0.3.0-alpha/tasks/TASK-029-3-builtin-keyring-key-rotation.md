# [TASK-029-3] Built-in Keyring & Multi-Key Rotation Manager (`keys`, `activeKid`, `allowedKids`)

- **Status**: `[x] COMPLETED`
- **Priority**: `P2 (Medium / Recommended)`
- **Parent Epic**: `[TASK-029]` (file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/archive/v0.3.0-alpha/tasks/TASK-029-rogue-admin-crypto-hardening-epic.md)
- **Target Milestone**: `v0.3.0-alpha`
- **Component / Package**: `@katlux/providers` (`EncryptionProvider`, `AEncryptionProvider`, `types.ts`)
- **Assignee**: Unassigned
- **Source Reference**: Security Review Item K3

---

## Rogue-Admin Threat Model & Gaps Closed

In database systems supporting long-term encryption, cryptographic keys must rotate periodically (e.g. annual key rotation or re-keying after team membership changes).
- Currently, `IProviderEncryptionOptions` only accepts a single `key` or dynamic function. Supporting multiple active/legacy keys required consumer applications to write complex custom provider wrappers.
- Without a native keyring registry, incoming payloads with unexpected or malicious `kid` identifiers cannot be validated against a known whitelist, opening risks of unauthorized key routing or untrusted decryption contexts.
- Introducing a built-in keyring `keys: Record<string, TKeyProvider | IKeyPair>` with an `activeKid` parameter enables:
  1. Safe zero-downtime key rotation: existing records encrypted under older keys (e.g. `k2025`) decrypt seamlessly while new writes use `activeKid` (e.g. `k2026`).
  2. Automatic enforcement of allowed key identifiers: any payload with a `kid` not in `keys` is rejected by default.

---

## Technical Specification & API Changes

### 1. Type Definitions (`types.ts`)
Extend `IProviderEncryptionOptions` and `IEncryptionContext`:
```typescript
export interface IProviderEncryptionOptions {
  /** Single key or key provider (legacy/simple mode) */
  key?: TKeyProvider | IKeyPair

  /**
   * Built-in Keyring dictionary mapping Key Identifiers (kid) to keys or key provider functions.
   * e.g. {
   *   'key-2025-v1': 'secret-passphrase-v1',
   *   'key-2026-v2': 'secret-passphrase-v2'
   * }
   */
  keys?: Record<string, TKeyProvider | IKeyPair>

  /**
   * Active key identifier from `keys` to use for all outbound encryption operations.
   * Envelopes produced will set `kid: activeKid`.
   */
  activeKid?: string

  /**
   * Whitelist of permitted kid values. Defaults to Object.keys(keys) if keys is provided.
   */
  allowedKids?: string[]
}
```

### 2. Encryption & Decryption Routing (`AEncryptionProvider.ts` / Concrete Providers)
- **Outbound Encryption**:
  - If `keys` and `activeKid` are configured:
    - Select key from `keys[activeKid]`.
    - Set `envelope.kid = activeKid`.
  - Else fallback to `key`.
- **Inbound Decryption**:
  - When decrypting envelope:
    - If `payload.kid` is present:
      - Verify that `payload.kid` is included in `allowedKids` (or `keys`). If not, throw unauthorized key error.
      - Resolve key from `keys[payload.kid]`.
    - If `payload.kid` is missing:
      - Use `activeKid` or default `key`.
- **Key Warmup (`warmupKey`)**:
  - Iterates and warms up all keys in `keys` (or warms `activeKid` on startup).

---

## Acceptance Criteria
- [x] Specifying `keys: { [kid]: key }` and `activeKid` automatically tags outbound encrypted envelopes with `kid: activeKid`.
- [x] Payloads encrypted with legacy `kid` (e.g. `kid: 'v1'`) decrypt successfully using the corresponding key from `keys`.
- [x] Envelopes carrying an unknown or unregistered `kid` are rejected with a clear security error.
- [x] Multi-key warmup resolves all keys concurrently without race conditions.
- [x] Works identically across `CWebCryptoEncryptionProvider` and `CNodeCryptoEncryptionProvider`.
- [x] Unit & integration tests in `packages/katlux-providers/services/EncryptionProvider/builtin-keyring.spec.ts`.

---

## Verification
- Test file: `packages/katlux-providers/services/EncryptionProvider/builtin-keyring.spec.ts`
- Command: `npx vitest run packages/katlux-providers/services/EncryptionProvider/builtin-keyring.spec.ts`
