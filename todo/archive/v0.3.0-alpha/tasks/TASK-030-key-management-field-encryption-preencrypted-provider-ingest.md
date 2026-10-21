# [TASK-030] Cryptographic Key Management, Field-Level Ciphers & Pre-Encrypted Provider Ingestion

- **Status**: `[x] COMPLETED`
- **Priority**: `P1 (High)`
- **Target Milestone**: `v0.3.0-alpha`
- **Component / Package**: `@katlux/providers` (`CKeyManager`, `AEncryptionProvider`, `CSearchIndex`, `CAPIFlatClientDataProvider`, `types.ts`)
- **Assignee**: Antigravity
- **Origin**: E2EE Production Architecture Feedback (Zero-Trust Contact & Financial Data Protection in KazanLedger)

---

## 1. Context & Motivation

During the implementation of end-to-end zero-knowledge encryption for multi-tenant GDPR contacts and catalog pricing, five architectural gaps in `@katlux/providers` forced application code to implement over 250 lines of repetitive cryptographic boilerplate, manual Web Crypto RSA/HMAC/ECDSA primitives, dummy-object wrappers, and custom API-fetch-and-decrypt pipelines.

By standardizing these capabilities directly within `@katlux/providers`, Katlux will provide comprehensive first-class support for zero-knowledge SaaS architectures where servers store ciphertext envelopes and blind index hashes.

---

## 2. Feature Breakdown & Technical Specifications

### Feature 1: HMAC Key Wrapping & Unwrapping in `CKeyManager`
`CKeyManager` already implements `wrapAccountKeyForUser` and `unwrapAccountKeyForUser` for AES data keys (`format: 'raw'`, algorithm `AES-GCM`). However, it lacks native counterparts for HMAC keys used in blind search indexing.

**API Specification (`CKeyManager.ts`)**:
```typescript
/**
 * Wraps an HMAC blind indexing key for a specific recipient user using their RSA-OAEP public key.
 * Returns a Base64-encoded wrapped key string.
 */
static async wrapHMACKeyForUser(
  hmacKey: CryptoKey,
  userPublicKey: CryptoKey
): Promise<string>

/**
 * Unwraps a Base64-encoded HMAC key using a recipient's RSA-OAEP private key.
 * Restores the CryptoKey configured for HMAC signing and verification.
 */
static async unwrapHMACKeyForUser(
  wrappedKeyBase64: string,
  userPrivateKey: CryptoKey,
  hash: 'SHA-256' | 'SHA-384' | 'SHA-512' = 'SHA-256',
  extractable: boolean = false
): Promise<CryptoKey>
```
- **Security Constraints**: Zero intermediate raw key byte buffers in memory inside `finally` blocks. Strictly validate key algorithm compatibility (`RSA-OAEP`).

---

### Feature 2: ECDSA Key Import from PEM in `CKeyManager`
`CKeyManager.importPublicKeyFromPEM` and `importPrivateKeyFromPEM` only support `RSA-OAEP` and `ECDH`. Applications using ECDSA (NIST P-256 / secp256r1) for digital signatures, audit logs, and access grants currently have to write custom PEM header/footer strippers and raw SPKI/PKCS#8 byte parsers.

**API Specification (`CKeyManager.ts`)**:
- Expand `importPublicKeyFromPEM` and `importPrivateKeyFromPEM` algorithms to accept `'ECDSA'`:
  - `algorithm: 'RSA-OAEP' | 'ECDH' | 'ECDSA'`
  - For `ECDSA` public keys: `importAlgorithm = { name: 'ECDSA', namedCurve: curve }`, `usages = ['verify']`.
  - For `ECDSA` private keys: `importAlgorithm = { name: 'ECDSA', namedCurve: curve }`, `usages = ['sign']`.
- Provide dedicated convenience aliases:
  ```typescript
  static async importECDSAPublicKeyFromPEM(
    pem: string,
    curve: 'P-256' | 'P-384' | 'P-521' = 'P-256'
  ): Promise<CryptoKey>

  static async importECDSAPrivateKeyFromPEM(
    pem: string,
    curve: 'P-256' | 'P-384' | 'P-521' = 'P-256'
  ): Promise<CryptoKey>
  ```

---

### Feature 3: Primitive Field-Level Encrypt & Decrypt (`encryptField` / `decryptField`)
`AEncryptionProvider.encrypt()` and `decrypt()` primarily operate on full records/objects or arrays with `options.fields`. In UI forms, modal dialogs, and composables, developers frequently need to encrypt or decrypt a **single scalar string** with contextual Authenticated Additional Data (AAD) binding (`recordId`, `fieldName`, sibling `aadFields`).

Currently, developers must construct dummy objects (`{ id: context.recordId, [context.fieldName]: value }`), pass them to `cipher.encrypt()`, and extract the envelope.

**API Specification (`types.ts`, `AEncryptionProvider.ts`, `CWebCryptoEncryptionProvider.ts`, `CNodeCryptoEncryptionProvider.ts`)**:
```typescript
export interface IFieldEncryptionContext extends IEncryptionContext {
  recordId?: string | number
  fieldName?: string
  aadFields?: Record<string, any>
  baseAad?: string
}

/**
 * Encrypts a single scalar value with contextual AAD binding into an IEncryptedPayload envelope.
 */
async encryptField(
  value: any,
  context?: IFieldEncryptionContext
): Promise<IEncryptedPayload>

/**
 * Decrypts a single IEncryptedPayload envelope back into its scalar plaintext value using contextual AAD.
 */
async decryptField(
  envelope: IEncryptedPayload,
  context?: IFieldEncryptionContext
): Promise<any>
```
- Contextual AAD is deterministically formatted: `aad:${baseAad}|record:${recordId}|ctx:${sortedFields}|field:${fieldName}` using existing `_bindFieldAad` logic without requiring dummy object allocation.

---

### Feature 4: Standalone Blind Index Utility (`computeBlindIndex`)
For exact-match database lookups and uniqueness constraints on encrypted fields (e.g. `tin_bidx`, `email_bidx`), applications compute deterministic HMAC-SHA256 hashes. Katlux's `CSearchIndex.computeToken()` already performs Unicode NFKC normalization, whitespace trimming, lowercasing, and HMAC-SHA256 hex encoding, but keeps this logic internal.

**API Specification**:
1. In `CKeyManager`:
   ```typescript
   /**
    * Computes a deterministic HMAC-SHA256 blind index hash for an arbitrary term using the supplied CryptoKey.
    */
   static async computeBlindIndex(value: any, hmacKey: CryptoKey): Promise<string>
   ```
2. In `AEncryptionProvider` and `CSearchIndex`:
   ```typescript
   /**
    * Computes a blind index hash using the provider or search index's configured HMAC key.
    */
   async computeBlindIndex(value: any): Promise<string>
   ```

---

### Feature 5: `CAPIFlatClientDataProvider` Pre-Encrypted Ingest & Search Indexing
In zero-knowledge applications, API endpoints return records that are **already encrypted envelopes** (`{ __encrypted: true, ciphertext, iv, ... }`).
Currently:
1. `CAPIFlatClientDataProvider.onDataReceived` sets `this.allData = rows` directly without executing the search indexing pipeline.
2. `CSearchIndex.indexRow` explicitly skips any property where `rawVal.__encrypted === true`.

As a result, client-side filtering (`contains`, `==`, `!=`, `in`, `useKatluxFilter`) completely fails on pre-encrypted datasets, forcing developers to bypass `CAPIFlatClientDataProvider` and manually maintain custom fetch $\to$ decrypt $\to$ `CFlatClientDataProvider.setData()` workflows.

**API Specification & Behavior**:
- Update `IProviderEncryptionOptions`:
  ```typescript
  export interface IProviderEncryptionOptions {
    // ...existing options
    /**
     * Set to true if API endpoints return pre-encrypted ciphertext envelopes.
     * When true, CAPIFlatClientDataProvider decrypts indexed fields during ingest to populate CSearchIndex.
     */
    preEncrypted?: boolean
  }
  ```
- In `CAPIFlatClientDataProvider`:
  - On `onDataReceived`, if `searchIndex` is active:
    - If `preEncrypted: true` (or auto-detected encrypted envelopes), perform a transient in-memory decryption pass on the indexed fields to populate `CSearchIndex` without exposing plaintext in persistent raw data storage.
- In `CSearchIndex`:
  - Provide `indexRowDecrypted(row: any, decryptedPlaintext: Record<string, any>): Promise<void>` so data providers can pass decrypted search fields directly to the index even when the row in `allData` contains `{ __encrypted: true }` envelopes.
  - Retain the security invariant that ciphertext itself is never indexed into trigram/exact tokens.

---

## 3. Acceptance Criteria

- [x] **HMAC Key Wrapping (`CKeyManager`)**:
  - `CKeyManager.wrapHMACKeyForUser()` successfully wraps an HMAC `CryptoKey` with an RSA-OAEP public key.
  - `CKeyManager.unwrapHMACKeyForUser()` unwraps the Base64 envelope with an RSA-OAEP private key and restores a functional HMAC signing `CryptoKey`.
  - Zero-fill memory security for raw key buffers verified.
- [x] **ECDSA Key Import (`CKeyManager`)**:
  - `importPublicKeyFromPEM()` and `importPrivateKeyFromPEM()` accept `'ECDSA'` algorithm and curves (`P-256`, `P-384`, `P-521`).
  - Added convenience methods `importECDSAPublicKeyFromPEM` and `importECDSAPrivateKeyFromPEM`.
  - Keys can sign and verify ECDSA signatures with Web Crypto `subtle.sign` and `subtle.verify`.
- [x] **Atomic Field-Level Cipher (`AEncryptionProvider`)**:
  - `cipher.encryptField(value, context)` produces a valid `IEncryptedPayload` envelope with bound AAD context (`recordId`, `fieldName`, `aadFields`).
  - `cipher.decryptField(envelope, context)` restores the plaintext scalar.
  - Tampering with `recordId` or sibling `aadFields` triggers an authentication tag error on `decryptField`.
  - Implemented across `CWebCryptoEncryptionProvider` and `CNodeCryptoEncryptionProvider`.
- [x] **Blind Index Utility**:
  - `CKeyManager.computeBlindIndex(val, hmacKey)` produces deterministic lowercase hex output with NFKC normalization.
  - `cipher.computeBlindIndex(val)` and `searchIndex.computeBlindIndex(val)` provide convenient zero-config blind indexing.
- [x] **Pre-Encrypted Ingest & Search Indexing (`CAPIFlatClientDataProvider`)**:
  - `CAPIFlatClientDataProvider` accepts `encryption: { preEncrypted: true, searchIndex: true, ... }`.
  - When pre-encrypted rows arrive via `onDataReceived`, indexed fields are decrypted in-memory to build `CSearchIndex` tokens.
  - Filters (`==`, `!=`, `in`, `contains`) in `CFlatClientDataProvider` and `useKatluxFilter` successfully filter pre-encrypted records.
  - No need for application-level custom fetch-and-decrypt loops in consumer pages (`contacts`, `prices`).
- [x] **Documentation & Skills Sync**:
  - Update `.agents/skills/katlux-providers/SKILL.md` with new `CKeyManager`, field-level cipher, and pre-encrypted provider options.
  - All existing provider and encryption unit tests pass (`npx vitest run packages/katlux-providers`).

---

## 4. Verification

```bash
# Run EncryptionProvider and DataProvider test suites
npx vitest run packages/katlux-providers/services/EncryptionProvider
npx vitest run packages/katlux-providers/services/DataProvider

# TypeScript typechecking
npx tsc -p packages/katlux-providers/tsconfig.json --noEmit
```
