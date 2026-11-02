# [DEBT-017] Cryptographic Primitives, Key Lifecycle & Storage Hardening (Minor Audit Findings)

- **Status**: `[x] CLOSED`
- **Priority**: `P3 (Low / Hardening & Technical Debt)`
- **Target Milestone**: `v0.4.0-alpha`
- **Component / Package**: `@katlux/providers` / `CKeyManager.ts`, `CWebCryptoAESCBCProvider.ts`, `reencryptDataset.ts`, `CKeyPinningStore.ts`
- **Related Audit Findings**: Security Audit - Şifreleme Minörleri (Çekirdek)
- **Assignee**: Unassigned

---

## Description

The security audit identified a cluster of secondary hardening opportunities, legacy fallbacks, and boundary edge cases across the core encryption, CBC cipher, dataset migration, and key pinning modules:

### 1. KDF & Iteration Safeguards
- **`kdf: 'none'` Still Selectable**: `kdf: 'none'` (raw SHA-256) is still permitted with only a `console.warn`. Envelopes lacking `kdf` default to unsalted SHA-256. In strict mode, `kdf: 'none'` should be rejected unless an explicit opt-in flag (`allowInsecureKdf: true`) is provided.
- **Envelope-Driven PBKDF2 Iteration Cap**: Decryption blindly trusts `payload.iter` up to 600,000 iterations. A malicious envelope specifying `iter: 600000` can trigger CPU exhaustion on the recipient. A configurable ceiling (`maxAllowedIterations: 350000`) should be enforced.

### 2. Key Extractability & CBC Cipher
- **`generateAESKey` Default Extractability**: `generateAESKey` and `unwrapKey` default to `extractable: true` (documented for multi-tenant SaaS key sharing). For stricter defense-in-depth against XSS memory scraping, support `extractable: false` by default when key wrapping/export is not required.
- **CBC Provider Extractability Requirement**: `CWebCryptoAESCBCProvider` throws if the passed `CryptoKey` is not extractable (it needs raw bytes to derive the companion HMAC key). It should support passing pre-derived, non-extractable key pairs `{ encKey, macKey }`.
- **CBC `kid` / `allowedKids` Whitelist**: The CBC provider path drops `kid` and `allowedKids` verification. Align CBC envelope format and whitelist checks with the main GCM provider.

### 3. Stream Cipher Key Consistency
- **Stream Cipher String Key Semantics**: In `CWebCryptoStreamCipher.ts`, a string key is assumed to be a raw Base64-encoded key rather than a human passphrase stretched via PBKDF2 (opposite of all other Katlux providers). Clarify and align key derivation semantics.

### 4. Migration Tool Resilience (`reencryptDataset.ts`)
- **Return Value on Abort**: When aborted via `AbortSignal`, `reencryptBatch` incorrectly returns `success: true`. It must return `success: false` and set `aborted: true`.
- **CAS Guard Without Version Field**: When records lack a version/timestamp field, optimistic concurrency (CAS) is silently skipped, allowing concurrent writes to be overwritten. Warn or provide a strict mode.
- **Progress Checkpointing**: Long-running batch re-encryption has no persistent progress callback/checkpointing.

### 5. Key Pinning Store (`CKeyPinningStore.ts`)
- **LocalStorage Pin Tampering**: Storing pinned public keys in raw `localStorage` lacks integrity protection; an XSS payload calling `localStorage.clear()` wipes pins and forces a silent fresh TOFU. Document this threat boundary.
- **SSR Misleading Error**: In SSR environments without `localStorage`, key pinning throws `"Pinned undefined"`. Fail gracefully with a descriptive error.
- **Attestation Version Check**: `CKeyManager.verifyAttestation` does not validate `attestation.version`. Ensure version equals `1`.

---

## Acceptance Criteria

1. **KDF & Iteration Guardrails**:
   - In `strict: true` mode, reject envelopes with `kdf: 'none'` or missing `kdf`.
   - Enforce an iteration ceiling (`maxAllowedIterations`, default: `350000`); reject envelopes exceeding this limit with `ERR_EXCESSIVE_KDF_ITERATIONS`.
2. **Key Extractability**:
   - Allow `CWebCryptoAESCBCProvider` to accept `{ encKey: CryptoKey, macKey: CryptoKey }` with non-extractable keys.
   - Align `allowedKids` whitelist enforcement in the CBC provider.
3. **Migration Fixes**:
   - Return `success: false` and `aborted: true` when `reencryptBatch` is aborted.
   - Add optional progress persistence callback `onProgress?(checkpoint: { lastProcessedId: any, count: number }): Promise<void>`.
4. **Key Pinning Hardening**:
   - Check `attestation.version === 1` in `verifyAttestation`.
   - Provide a clean error message when `CLocalStorageKeyPinningStore` is accessed in SSR environments.
