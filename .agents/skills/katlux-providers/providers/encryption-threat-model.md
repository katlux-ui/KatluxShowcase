# Katlux Encryption Architecture: Threat Model, Boundaries & Contracts

> Part of the Katlux Cryptographic Architecture (`@katlux/providers`).
> See [encryption.md](encryption.md) for the master index.

---

## 1. E2EE Architecture & Threat Model Boundary

- **Primary Objective**: Provide robust **End-to-End Encryption (E2EE)** to prevent catastrophic server-side data leaks (database dumps, cloud infrastructure compromises, rogue backend admin access). In multi-tenant, multi-user SaaS architectures, all GDPR-protected and sensitive data is stored and relayed exclusively as ciphertext envelopes (`__encrypted: true`).
- **Multi-User Role-Based Key Sharing**: Users with appropriate roles (defined in database permissions) can encrypt and decrypt shared tenant data. Roles may contain symmetric keys or wrapped/encrypted keys. Keys may exist in memory or be wrapped for secure transport across the network to client sessions.
- **Asymmetric Sender Authenticity Boundary**: Hybrid asymmetric ciphers (`CRSAEncryptionProvider`, `CECDHEncryptionProvider`) provide **recipient confidentiality** (only the holder of the recipient private key can decrypt), but do **not** provide sender authenticity on their own—anyone possessing the recipient public key can encrypt envelopes. In multi-user multi-tenant architectures where write authenticity must be strictly enforced, pair asymmetric encryption with digital signatures (ECDSA/Ed25519) or symmetric tenant role keys (AES-GCM).
- **Explicit Non-Goals (Client Endpoint Security)**: The encryption system does **not** protect against client-side compromise (OS-level trojans, hardware keyloggers, screen grabbers, or malicious browser extensions). Once data is legitimately decrypted in client DOM/memory for the authorized user to view, local endpoint security is the user's/device owner's responsibility.

---

## 2. Envelope Contract (`IEncryptedPayload`)

All Katlux encrypted payloads conform to a standardized envelope format:

```ts
export interface IEncryptedPayload {
  __encrypted: true
  ciphertext: string      // Base64 ciphertext (always present)
  alg: string             // 'AES-GCM' | 'AES-CBC-256+HMAC-SHA-256' | 'RSA-OAEP-4096+AES-GCM-256' | 'ECDH-P-256+AES-GCM-256'
  kid?: string            // Key identifier / version for key rotation tracking
  iv?: string             // Base64 IV
  salt?: string           // Base64 KDF salt
  kdf?: string            // 'PBKDF2' | 'HKDF'
  iter?: number           // PBKDF2 iteration count (default: 310,000, clamped [1,000, 600,000])
  tag?: string            // Explicit HMAC tag (AES-CBC)
  wrappedKey?: string     // Base64 RSA-wrapped AES key (RSA hybrid)
  sharedKey?: boolean     // Shared DEK marker for field-level encryption
  epk?: JsonWebKey        // Ephemeral public key (ECDH)
}
```

### Polymorphic Verification
```ts
import { isEncrypted, AEncryptionProvider } from '@katlux/providers'

// Fast runtime envelope check:
if (isEncrypted(data)) {
  // Safe to route to decrypt()
}
```

---

## 3. Provider Options (`IProviderEncryptionOptions`)

```ts
export interface IProviderEncryptionOptions {
  enabled?: boolean           // Master toggle (default: false)
  key?: TKeyProvider          // Single key or key provider (legacy/simple mode)
  keys?: Record<string, TKeyProvider | IKeyPair> // Built-in Keyring dictionary mapping kid to keys
  activeKid?: string          // Active key identifier from keys to use for outbound encryption
  kid?: string                // Key identifier / version (e.g. 'v1', 'tenant-a-key-2026')
  aad?: string | Uint8Array | ArrayBuffer | ((record: Record<string, unknown>, field: string) => string | Uint8Array | ArrayBuffer) // AEAD Additional Data or dynamic callback
  aadFields?: string[]        // Sibling record fields to deterministically bind into AAD (e.g. ['contact_id', 'version'])
  baseAad?: string            // Optional base prefix for AAD context binding
  bindRequestContextAad?: boolean // default: false. Opt-in request context binding (req:${method}:${normalizedUrl}) into outer transport AEAD AAD
  decryptOnSSR?: boolean      // default: false. Prevents SSR decryption unless explicitly enabled with server secrets
  fields?: string[]           // Field-level encryption: only encrypt listed fields
  strict?: boolean            // Enforces strict decryption: unencrypted plaintext in `fields` triggers injection violation; defaults allowedAlgorithms to ['AES-GCM']
  allowedAlgorithms?: string[] // Whitelist of permitted cipher algorithms (e.g. ['AES-GCM'])
  allowedKids?: string[]      // Whitelist of permitted Key Identifiers (kid); defaults to Object.keys(keys)
  onDecryptError?: ((info: IDecryptErrorInfo) => unknown) | boolean | string // Per-field error hook, safe fallback marker, or true for '[⚠ Decryption Error]'
  searchIndex?: boolean       // Enables HMAC-SHA256 blind index and trigram search index on encrypted fields
  decryptedCache?: boolean    // default: false. Enables in-memory decrypted row cache for local filtering without blind index
  preEncrypted?: boolean      // Set to true if API endpoints return pre-encrypted ciphertext envelopes; enables in-memory index decryption
  hmacKey?: TKeyProvider      // Optional dedicated HMAC key for search indexing (defaults to encryption key)
  algorithm?: 'AES-GCM' | string  // default: 'AES-GCM'
  customProvider?: IEncryptionProvider  // Custom cipher adapter (e.g. CRSA, CECDH, AES-CBC)
  kdf?: 'none' | 'pbkdf2' | 'hkdf'  // Key derivation strategy:
                              // - 'pbkdf2': Recommended for human passphrases/passwords (OWASP recommended rounds)
                              // - 'hkdf': For high-entropy IKM / subkey derivation (warns if used with string passwords)
                              // - 'none': When supplying pre-derived 256-bit raw keys, Buffers, or CryptoKeys
  kdfIterations?: number      // PBKDF2 rounds (default: 310,000 per OWASP, clamped [1,000, 600,000])
  kdfHash?: 'SHA-256' | 'SHA-512' // KDF hash algorithm
  kdfSalt?: string | Uint8Array | ArrayBuffer // Optional static salt (random salt in envelope if omitted)
  publicKey?: CryptoKey       // Optional public key for asymmetric encryption
  privateKey?: CryptoKey      // Optional private key for asymmetric decryption
  recipientPublicKey?: CryptoKey // Recipient public key for hybrid encryption
  recipientPrivateKey?: CryptoKey // Recipient private key for hybrid decryption
  curve?: 'P-256' | 'P-384' | 'P-521' // Curve for ECDH providers
  info?: string               // Optional context/info string for HKDF
}
```

---

## 4. Factory & Base Provider Creation

```ts
import { createEncryptionProvider } from '@katlux/providers'

// Automatically selects and configures the appropriate cipher engine:
const cipher = createEncryptionProvider({
  algorithm: 'AES-GCM',
  key: process.env.DATA_KEY,
  kid: 'v1'
})
```

---

## 5. Security Lifecycle & Memory Hygiene

- **Memory Zeroization**: Intermediate plaintext byte buffers (`Uint8Array`, `Buffer`) are immediately zeroed in memory via `.fill(0)` within `finally` blocks.
- **Session Cleanup (`clearKeys()` / `dispose()`)**: Calling `clearKeys()` or `dispose()` on any provider clears in-memory CryptoKeys, zeroes cached key buffers, and invalidates derived key caches upon user logout.
- **SSR Confidentiality Guard**: With `decryptOnSSR: false` (default zero-trust setting), sensitive payloads remain as encrypted envelopes in server memory and HTML hydration strings.

---

## 6. Blind Indexing Trust Models & Information Leakage Profile (BUG-034)

### Architectural Trust Models
1. **End-to-End Zero-Plaintext (Client-Side Query Rewriting)**:
   - The client holds the dedicated HMAC search key (`hmacKey`).
   - The client computes HMAC blind index tokens locally using `rewriteEncryptedFilters` before query transmission.
   - The client transmits **only** opaque HMAC token hashes (`name_bidx = <hash>`) over the wire. The server queries encrypted index columns and never observes plaintext search terms.
2. **Server-Side Blind Indexing (Protected Persistence)**:
   - The client transmits the search string to the server over HTTPS.
   - The server computes HMAC blind index tokens in memory and filters encrypted rows without decrypting records or persisting plaintext.
   - *Boundary Note*: Because search terms travel over HTTP in this model, it protects database persistence at rest but does **not** constitute "zero plaintext over HTTP".

### Cryptographic Leakage Disclosures
- **Deterministic Equality Tokens (`==`, `in`)**:
  - Deterministic HMAC hashes preserve 1-to-1 equivalence, which exposes the exact frequency distribution of the underlying data.
  - Highly vulnerable to frequency analysis and dictionary attacks on low-entropy fields (e.g. `gender`, `marital_status`, boolean flags, or common cities).
- **Trigram Tokens (Substring Search)**:
  - Substring matching via character trigrams leaks approximate term lengths and character co-occurrence patterns.
- **Scope Recommendations**:
  - **Safe**: High-entropy fields with dedicated, isolated HMAC keys (`email`, `ssn`, `tax_id`, `account_number`, `uuid`).
  - **Unsafe**: Low-entropy enum fields, booleans, and small categorical datasets. Never blind index low-cardinality columns.

