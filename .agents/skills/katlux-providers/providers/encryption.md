# Katlux Cryptographic Architecture & Encryption Suite (`@katlux/providers`) Master Index

> **Atomic Architecture**: To minimize prompt context and token consumption, the Katlux encryption architecture is split into 8 focused atomic specifications. Read **only** the atomic document required for your task.

---

## 1. Atomic Encryption Specifications

| Document | Topic & Focus | Core Classes & Primitives | Document Link |
| :--- | :--- | :--- | :--- |
| **Threat Model & Contracts** | E2EE architecture, GDPR Art. 32/34(3)(a)/17 compliance mapping, Art. 9 prohibitions, client `hmacKey` oracle & web-origin JS boundaries, envelope schema, provider options | `IEncryptedPayload`, `IProviderEncryptionOptions`, `createEncryptionProvider`, `isEncrypted` | [encryption-threat-model.md](encryption-threat-model.md) |
| **Symmetric Ciphers** | AES-GCM-256, authenticated AES-CBC, Node sync cipher, keyring rotation, strict decryption, dynamic AAD | `CWebCryptoEncryptionProvider`, `CWebCryptoAESCBCProvider`, `CNodeCryptoEncryptionProvider` | [encryption-symmetric.md](encryption-symmetric.md) |
| **Asymmetric Hybrid Ciphers** | RSA-OAEP-4096 and ECDH ephemeral hybrid encryption, SPKI/PKCS#8 PEM import/export | `CRSAEncryptionProvider`, `CECDHEncryptionProvider`, `importPublicKeyFromPEM` | [encryption-asymmetric.md](encryption-asymmetric.md) |
| **Key Lifecycle & Derivation** | Tenant key generation, ADEK wrapping/rewrapping, RFC 8785 canonical JSON access grants, domain-separated KDF, master passphrase re-keying | `CKeyManager`, `canonicalizeJson`, `deriveAuthAndEncryptionKeys`, `rekeyUserKeypair` | [encryption-key-management.md](encryption-key-management.md) |
| **Key Pinning (TOFU) & Attestations** | Trust-On-First-Use key store, signed key-reset attestation protocol, 7 strict verification rules, memory/storage adapters | `IKeyPinningStore`, `CKeyPinningStore`, `CMemoryKeyPinningStore`, `CLocalStorageKeyPinningStore`, `CIndexedDBKeyPinningStore`, `verifyAndPinKey`, `signKeyResetAttestation` | [encryption-key-pinning.md](encryption-key-pinning.md) |
| **Web Streams Chunked AEAD** | Constant-memory chunked streaming cipher, v3 header framing protocol, blob helpers, Node stream interoperability | `CWebCryptoStreamCipher`, `createEncryptionStream`, `createDecryptionStream`, `encryptBlob`, `decryptBlob` | [encryption-streaming.md](encryption-streaming.md) |
| **Field Encryption & Ingestion** | Row scalar encryption, eager client ingestion, pre-encrypted datasets, blind indexing, trigram substring queries, SQL schema | `encryptField`, `decryptField`, `AEncryptedClientProvider`, `CSearchIndex`, `computeBlindIndex` | [encryption-field-level.md](encryption-field-level.md) |
| **Searchable Encryption & Threat Model** | HMAC-SHA256 blind indexing (`_bidx` pseudonymisation), trigram auxiliary-dataset reconstruction & GDPR Art. 9 prohibition, client `hmacKey` oracle boundary, field suitability matrix | `rewriteEncryptedFilters`, `computeMultiBlindIndex`, `IBlindIndexKeyring` | [encryption-searchable.md](encryption-searchable.md) |
| **Cross-Language Wire Format & Interop** | JSON plaintext framing, ciphertext+tag layout, `canonical-field-v1` AAD grammar, DB auto-increment `INSERT` pitfall, `resolveSalt` unpadded Base64 rules, `lp1` blind-index recipe | `serializePlaintextToBytes`, `buildCanonicalFieldAad`, `resolveSalt`, `computeBlindIndex` | [encryption-wire-format.md](encryption-wire-format.md) |

---

## 2. Decision Matrix: Which Cryptographic Tool to Use?

| Requirement / Scenario | Recommended Solution | Documentation |
| :--- | :--- | :--- |
| Encrypting database rows or API payloads in browser, Node.js, or edge isolates | `CWebCryptoEncryptionProvider` (AES-GCM-256) | [encryption-symmetric.md](encryption-symmetric.md) |
| Deploying Zero-Knowledge E2EE on Cloudflare Workers / V8 edge runtimes (`workerd`) | Client-only `CWebCryptoEncryptionProvider` + `decryptOnSSR: false` (zero DEKs / `hmacKey` on Worker; never run `getRandomValues()` in global scope) | [encryption-threat-model.md](encryption-threat-model.md) |
| Fast synchronous encryption in high-throughput Node.js server routes (`node:crypto` only) | `CNodeCryptoEncryptionProvider.encryptSync` | [encryption-symmetric.md](encryption-symmetric.md) |
| Encrypting large files, media, or archives (> 5 MB) without memory bloat | `createEncryptionStream` / `encryptBlob` | [encryption-streaming.md](encryption-streaming.md) |
| Sharing tenant symmetric keys with specific users | `CKeyManager.wrapAccountKeyForUser` (RSA-OAEP) | [encryption-key-management.md](encryption-key-management.md) |
| Re-wrapping keys between users without exposing raw bytes | `CKeyManager.rewrapAccountKeyForUser` | [encryption-key-management.md](encryption-key-management.md) |
| Forward-secure ephemeral key exchange | `CECDHEncryptionProvider` | [encryption-asymmetric.md](encryption-asymmetric.md) |
| User password change without re-encrypting database payloads | `CKeyManager.rekeyUserKeypair` | [encryption-key-management.md](encryption-key-management.md) |
| Preventing rogue-admin public key substitution on peers | `CKeyManager.verifyAndPinKey` (TOFU store) | [encryption-key-pinning.md](encryption-key-pinning.md) |
| Encrypting sensitive columns while leaving IDs plaintext for sorting | `encryptField` / `AEncryptedClientProvider` | [encryption-field-level.md](encryption-field-level.md) |
| Exact-match lookups or substring search on encrypted database fields | `CSearchIndex` (HMAC-SHA256 blind indices & trigrams; never on GDPR Art. 9 data) | [encryption-searchable.md](encryption-searchable.md) |
| GDPR Art. 9 special-category data or Art. 17 crypto-shredding of backups | Pure unindexed `AES-256-GCM` + `CKeyManager` per-tenant/per-subject wrapped ADEKs | [encryption-threat-model.md](encryption-threat-model.md) |

---

## 3. Showcase Live Reference Pages

- **Overview & SSR**: `/providers/request/encryption`
- **Cross-Language Wire Format & Interop**: `/providers/encryption/wire-format`
- **Symmetric**: `/providers/classes/CWebCryptoEncryptionProvider` · `/providers/classes/CWebCryptoAESCBCProvider` · `/providers/classes/CNodeCryptoEncryptionProvider`
- **Asymmetric / Hybrid**: `/providers/classes/CRSAEncryptionProvider` · `/providers/classes/CECDHEncryptionProvider`
- **Key Management**: `/providers/classes/CKeyManager`
- **Base & Contracts**: `/providers/classes/AEncryptionProvider` · `/providers/interfaces/IEncryptionProvider` · `/providers/interfaces/IProviderEncryptionOptions`

---

## 4. Production Secret Hygiene & Runtime Configuration

- **Never Hardcode Secrets**: Passphrases, symmetric keys, and private keys must never be hardcoded into frontend bundles or repository source files.
- **DEKs vs. KEKs (Raw 32-Byte Keys for Record Encryption)**:
  - **Row, Field & Datatable Encryption**: Always pass a raw 32-byte binary Data Encryption Key (`Uint8Array` / `Buffer`) or an unwrapped non-extractable `CryptoKey` ADEK (`CKeyManager.generateAccountDataKey` / `unwrapAccountKeyForUser`). Do **not** pass a passphrase string with `kdf: 'pbkdf2'` directly to row/datatable encryption: every new provider instance (browser sessions, serverless cold starts, or `perRowSalt: true` migrations) generates a new random 16-byte salt, which trips the batch PBKDF2 salt-derivation DoS guard (`DEFAULT_MAX_SALT_DERIVATIONS = 5` in `strict: true`, `20` in non-strict -> `ERR_KDF_SALT_LIMIT_EXCEEDED`) and causes multi-second CPU latency on 25–50 row pages.
  - **User Passphrase KEK Derivation**: Reserve PBKDF2 (`CKeyManager.deriveAuthAndEncryptionKeys`) for deriving Key Encryption Keys (KEKs) that wrap/unwrap user keypairs or tenant ADEKs.
  - **High-Entropy 256-Bit `hmacKey`**: Always provision blind-index `hmacKey` as a cryptographically random 256-bit secret (never a human passphrase) because deterministic string `hmacKey` derivation uses a static domain salt (`katlux-blind-index-salt-v1`).
  - **AES-GCM Rotation Bound**: Rotate symmetric AES-GCM DEKs via keyrings and `reencryptDataset` well before $2^{32}$ (~4.29 billion) random-IV field encryptions per key (NIST SP 800-38D).
- **Dynamic Key Resolution & Zero-Knowledge vs. Edge/Server Trust Boundary**:
  - **True Zero-Knowledge E2EE (Primary Architecture — Recommended for Browser + Cloudflare Workers / Edge)**: Keep **zero DEKs and zero blind-index `hmacKey`s** on the server or Cloudflare Worker and keep `decryptOnSSR: false` (default). Pass an asynchronous client key callback `key: async () => await fetchUnwrappedTenantDek()` so all encryption, decryption, and `rewriteEncryptedFilters` token computation execute strictly in the browser while the edge Worker relays/queries opaque `__encrypted: true` envelopes and `*_bidx` / `*_trigrams` tokens.
  - **Server / Edge-Assisted Encryption (Non-Zero-Knowledge, Trusted-Server Boundary Only)**: Only when the server intentionally encrypts/decrypts payloads at rest or during SSR, use server-only Nuxt `useRuntimeConfig()` (never `useRuntimeConfig().public`) or platform secret bindings (`wrangler secret put` / `event.context.cloudflare.env`) decoded to a 32-byte binary key. **Edge / Cloudflare Workers (`workerd`) rules**: (1) never call `crypto.getRandomValues()`, `CKeyManager.generate*`, `fetch()`, or timers in global module scope — resolve keys and invoke ciphers lazily inside request handlers; (2) fail closed if a required secret binding is missing — never fall back to random in-memory keys across stateless isolates; (3) use `CWebCryptoEncryptionProvider` rather than Node-only `CNodeCryptoEncryptionProvider`; and (4) supply raw 32-byte DEKs or `kdf: 'hkdf'` (or `kdfIterations: 100_000` where `workerd` caps WebCrypto PBKDF2).
  - **Showcase & Local Sandbox**: Use client-only ephemeral browser keys (`useDemoCrypto()`) or lazy handler-scoped sandbox fixture helpers strictly isolated from production apps.

---

## 5. Controlled Information Leakage & Searchable Feature Toggles

> [!WARNING]
> Searchable Symmetric Encryption (SSE) always involves deliberate, controlled metadata leakage. In Katlux, all searchable features are **opt-in dials** so developers maintain governance over exposure:
> - **`blindIndex` (`_bidx`)**: Enables `==`, `!=`, `in`, `nin`. Leaks frequency distribution. **Strictly forbidden on low-cardinality fields** (status, gender, boolean, small enums).
> - **`trigrams` (`_trigrams`)**: Enables substring `contains`, `like` $\ge 3$ characters. Leaks substring overlap patterns and length.
> - **`rangeBuckets` (`_bucket`)**: Deterministic Shadow-Bucket Range Index enabling `<`, `<=`, `>`, `>=`, `between` and coarse sorting. **Not IND-CPA / not zero-leakage**: reveals bucket frequency distributions, bucket order relations, and empirical distribution profiles. Narrow widths (`< 100`) throw `ERR_BUCKET_STEP_TOO_NARROW` by default. **Do not use** narrow buckets on sensitive PII (`salary`, `age`, `birthDate`, `creditScore`); prefer unindexed `AES-256-GCM` or broad `$25,000+` tiers / `'year'` dates.
> - **`decryptedCache`**: Synchronizes in-memory decrypted row retention across both `AEncryptedClientProvider` (`_decryptedCache`) and UI components powered by `useVirtualDataset` (`KDatatable`, `KDataIterator`, `KTree` via `deliveredRowsCache`/`deliveredIndexCache`). Disabled by default (`false`) for zero-trust terminal security so previous-page and off-screen decrypted rows are evicted immediately on page switches, virtual scroll window shifts, and unmount while preserving multi-page/virtual selection tracking (`selectedRows`, `selectAll`, `unselectedRows`, `isRowSelected`) without caching unselected off-screen rows; when `true`, retains up to `maxDecryptedCacheSize` (default `5000`) rows via LRU without dropping currently visible rows.
> - **Client & Component Memory Lifecycle**: Client data providers keep the entire dataset encrypted in RAM (`allData`). Queries filter ciphertext tags via `CSearchIndex`, only the visible page or virtual viewport slice is decrypted on the fly with candidate false-positive pruning, and `useVirtualDataset` prunes off-screen decrypted rows on scroll/page transitions unless `decryptedCache: true` is enabled.
> - **Server Limitations**: In backend SQL databases, encrypted columns cannot be sorted (`ORDER BY`) or aggregated (`SUM`, `AVG`) without client-side decryption. Negated trigram and range-bucket filters fall back to match-all Stage-1 queries verified client-side (`≈ pageSize / p` rows scanned per page, short pages at `maxCandidateRefillPages`, approximate `rowCount`, deep-page and `fetchAll()` limits; `candidateRefillConcurrency` reduces latency, not rows scanned), while negated blind-index equality (`!=`/`ne`/`nin` with `Array`/`Set` on `*_bidx`) remains exact server-side `NotIn`. See [encryption-searchable.md](encryption-searchable.md) (Section 2.3) for the worked rare-vs-common example and mitigations.

