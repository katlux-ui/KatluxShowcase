# [BUG-053] `reencryptDataset` / `reencryptBatch`: Default Field AAD Fallback, Legacy Source KDF Resolution, Per-Row Salt Generation & Trigram Re-Indexing

- **Status**: `[x] CLOSED`
- **Priority**: `P1`
- **Target Milestone**: `v0.4.0-alpha`
- **Component / Package**: `@katlux/providers` (`reencryptDataset`, `reencryptBatch`)
- **Related Files**:
  - `packages/katlux-providers/services/EncryptionProvider/reencryptDataset.ts`
  - `packages/katlux-providers/services/EncryptionProvider/reencryptDataset.spec.ts`
  - `packages/katlux-providers/services/EncryptionProvider/types/migration.ts`

---

## 1. Problem Statement & Root Cause

While `reencryptDataset` and `reencryptBatch` were updated to align `buildAadString` with `AEncryptionProvider._bindFieldAad` and support PBKDF2 key derivation for string passphrases, four issues remain in key migration and re-indexing:

### Issue A: Field Envelopes Without `envelope.aad === true` Do Not Receive Default Provider Field AAD
In `reencryptDataset.ts:346-352`:
```ts
if (options.buildAad) {
    effectiveAad = options.buildAad(row, field)
} else if (options.baseAad !== undefined || options.aadFields || envelope.aad === true) {
    effectiveAad = buildAadString(row, field, idKey, options.baseAad, options.aadFields)
}
```
- `AEncryptionProvider._bindFieldAad` (`AEncryptionProvider.ts:410-447`) **always** binds `aad:${base}|record:${recordId}|field:${field}` when encrypting object fields in `fields` mode.
- If a dataset contains field envelopes created before `aad: true` boolean metadata was persisted on the envelope (so `envelope.aad` is `undefined`), and the caller invokes `reencryptDataset` without explicitly passing `baseAad` or `aadFields`, `effectiveAad` remains `undefined` and `CKeyManager.decryptPayload` fails with `ERR_REKEY_DECRYPT_FAILED`.

### Issue B: Legacy Source Envelopes Without `envelope.kdf` / `envelope.salt` Fail Decryption With String Passphrases & Lack `maxAllowedIterations` Guard
In `reencryptDataset.ts:304-312` (`getSourceKey`) and `L97-L115` (`resolveKeyringKey`):
- When a legacy source envelope has no `kdf` and no `salt` (`envelope.kdf === undefined`, `envelope.salt === undefined`) and the keyring entry for `sourceKid` is a string passphrase, `envKdf` is `undefined`, so `resolveKeyringKey` defaults `effectiveKdf` to `'pbkdf2'` with `saltOverride = undefined`.
- `CKeyManager.deriveKey` then generates a **fresh random 16-byte salt**, deriving a random key that cannot possibly decrypt the source envelope (instead of deriving the legacy `'none'` SHA-256 key when ` !envelope.kdf && !envelope.salt`, or rejecting it under strict mode).
- Additionally, `resolveKeyringKey` (`L103`) clamps `iterations` up to `600_000` (`Math.min(Math.max(rawIter, 1000), 600_000)`) without enforcing `maxAllowedIterations` (default `350_000`), allowing an attacker-modified `envelope.iter: 600000` in the database to amplify PBKDF2 CPU work during migration.

### Issue C: Target Passphrase Salt Is Reused Across All Rows and Batches
In `reencryptDataset.ts:542-544` and `L209-L218`:
- `reencryptDataset` generates a single `kdfSalt` before the batch loop and passes it to every `reencryptBatch` invocation, which stamps the identical `salt` onto every re-encrypted field envelope across the entire dataset.

### Issue D: Trigram Index Columns (`<field>_trigrams`) Are Not Re-Indexed During Blind-Index Key Rotation
In `reencryptDataset.ts:422-433`:
- When `options.blindIndex` / `options.blindIndexKeyring` is configured, `reencryptBatch` updates `<field>_bidx` via `CKeyManager.computeWriteBlindIndex(plaintext, bidxKeyring, { field: bf, type: 'eq' })`.
- However, there is no support for re-computing trigram token arrays (`<field>_trigrams` / `trigramFields`) using the active key in `bidxKeyring`. When a blind-index HMAC key is rotated and old keys are retired, substring search columns (`<field>_trigrams`) are left orphaned on the retired key.

---

## 2. Proposed Solution

1. **Always Attempt Provider Field AAD With Fallback in `reencryptBatch`**:
   - When `options.buildAad` is not provided, default `effectiveAad` to `buildAadString(row, field, idKey, options.baseAad, options.aadFields)`. If `envelope.aad !== true` and decryption with `effectiveAad` fails with `ERR_REKEY_DECRYPT_FAILED`, automatically retry once with `aad: undefined` (for unbound legacy envelopes) before reporting a row error.
2. **Fix Legacy Source KDF Resolution & Enforce `maxAllowedIterations`**:
   - In `getSourceKey` (`reencryptDataset.ts:304`), when `envelope.kdf` is `undefined` and `envelope.salt` is `undefined`, pass `kdfOverride = 'none'` (unless `strict` / `allowInsecureKdf: false` is set) so legacy unsalted envelopes can actually be decrypted and migrated to PBKDF2.
   - Enforce `maxAllowedIterations` (default `350_000`) in `resolveKeyringKey`, throwing `ERR_EXCESSIVE_KDF_ITERATIONS` if `iterationsOverride > maxAllowed`.
3. **Support Trigram Column Re-Indexing During Migration**:
   - Extend `IReencryptBatchOptions` / `IReencryptDatasetOptions` (`blindIndex.trigramFields?: string[]` or `trigramFields?: string[]`) so `reencryptBatch` also computes domain-separated trigram token arrays (`type: 'tri'`, `field: tf`) with the active `blindIndexKeyring` key and writes them to `${tf}_trigrams` in `patch` and `updatedRow`.

---

## 3. Acceptance Criteria

- [x] `reencryptBatch` and `reencryptDataset` successfully migrate Katlux field-encrypted rows even when `envelope.aad` is omitted and `baseAad`/`aadFields` are not explicitly passed.
- [x] Legacy source envelopes without `kdf`/`salt` can be decrypted from a string passphrase in `keyring` and upgraded to `kdf: 'PBKDF2'` with `iter: 310000`.
- [x] Source envelopes with `iter > maxAllowedIterations` (default `350_000`) are rejected with `ERR_EXCESSIVE_KDF_ITERATIONS`.
- [x] Configuring `trigramFields` (or `blindIndex.trigramFields`) in `reencryptBatch` / `reencryptDataset` re-computes `<field>_trigrams` using the active HMAC key from `blindIndexKeyring`.
- [x] Unit tests in `reencryptDataset.spec.ts` verify all four scenarios.

