import type { IEncryptedPayload, TKeyProvider, IDecryptErrorInfo } from './envelope'
import type { IKeyPair, TCbcKeyProvider, IKeyPinningStore, IVerifyAndPinOptions } from './keyring'
import type {
	TRangeBucketConfig,
	IRangeBucketPolicyOverride,
	IBlindIndexFieldConfig,
	IBlindIndexKeyring,
	ITrigramFieldConfig
} from './search'
import type { TEncryptionAlgorithm, TProviderEncryptionAlgorithm, TKdfStrategy, TKdfHash } from './algorithms'

/**
 * Shared constructor, keyring, KDF, policy, and asymmetric-security options
 * supported by all `AEncryptionProvider` subclasses and `createEncryptionProvider`.
 */
export interface IBaseEncryptionProviderOptions {
	/** Built-in Keyring dictionary mapping Key Identifiers (kid) to keys or key provider functions */
	keys?: Record<string, TKeyProvider | IKeyPair>
	/** Active key identifier from `keys` to use for all outbound encryption operations */
	activeKid?: string
	/** Optional Key Identifier for multi-role key routing and key rotation */
	kid?: string
	keyId?: string
	/** Whitelist of allowed Key Identifiers (kid). */
	allowedKids?: string[]
	/** Whitelist of permitted cryptographic algorithms (e.g. ['AES-GCM']). Defaults to ['AES-GCM'] in strict mode. */
	allowedAlgorithms?: TEncryptionAlgorithm[]
	/**
	 * Dedicated HMAC key for search indexing and blind index computation.
	 * Used only for fields explicitly opted into `blindIndexFields` and/or `trigramFields`
	 * (unlisted encrypted fields remain pure randomized AEAD ciphertext with zero companion search tokens).
	 * Must never default to or share the AES data encryption key.
	 */
	hmacKey?: TKeyProvider
	/**
	 * Key Derivation Function strategy ('none' | 'pbkdf2' | 'hkdf'). Defaults to 'pbkdf2'.
	 * - 'pbkdf2': Recommended for human passphrases/passwords (OWASP recommended with work factor iterations).
	 * - 'hkdf': For deriving subkeys from high-entropy cryptographic keys or secrets (not for low-entropy human passwords).
	 * - 'none': Direct key import for raw high-entropy 256-bit symmetric keys or CryptoKeys.
	 */
	kdf?: TKdfStrategy
	/**
	 * Number of PBKDF2 iterations for cipher key derivation and CSearchIndex blind-index HMAC derivation
	 * (default: 600,000 per OWASP recommendation; enforced within [1,000, maxAllowedIterations] without clamping).
	 * Edge/serverless runtimes such as Cloudflare Workers cap WebCrypto PBKDF2 at 100,000 iterations and will throw
	 * NotSupportedError on the server unless lowered (e.g., `100_000`) or `kdf: 'hkdf'` is used for high-entropy secrets.
	 */
	kdfIterations?: number
	/** Hash algorithm for PBKDF2 or HKDF ('SHA-256' | 'SHA-512', default: 'SHA-256') */
	kdfHash?: TKdfHash
	/** Optional static salt for KDF. If omitted, a cryptographically secure random salt is generated and included in the envelope. */
	kdfSalt?: string | Uint8Array | ArrayBuffer
	/** Optional context/info string or buffer for HKDF key derivation */
	info?: string | Uint8Array | ArrayBuffer
	/** Whether to allow legacy insecure KDF ('none' / raw SHA-256) when strict mode is active. Defaults to false. */
	allowInsecureKdf?: boolean
	/** Explicitly allows legacy fallback decryption without AAD when an envelope omits AAD or sets `aad: false` in non-strict mode. Defaults to false. */
	allowUnboundAadFallback?: boolean
	/** Maximum allowable PBKDF2 iterations during decryption (default: 1,000,000). Envelopes exceeding this ceiling are rejected with ERR_EXCESSIVE_KDF_ITERATIONS. */
	maxAllowedIterations?: number
	/** Maximum distinct uncached PBKDF2 salt derivations permitted per batch/call (default: 5 in strict mode; queued up to safety cap in non-strict mode). */
	maxSaltDerivations?: number
	/** Optional key-pinning store for Trust On First Use (TOFU) public key verification in asymmetric providers */
	pinningStore?: IKeyPinningStore
	/** Explicit peer/entity identifier required when pinning or verifying recipient public keys (never defaults to kid or 'default') */
	pinEntityId?: string
	/** Optional dedicated peer/entity identifier for pinning senderVerifyPublicKey on decryption (falls back to pinEntityId when omitted). Configuring senderPinEntityId without senderVerifyPublicKey fails closed with ERR_SENDER_SIGNATURE_KEY_MISSING. */
	senderPinEntityId?: string
	/** Additional options forwarded to CKeyManager.verifyAndPinKey (trustedAuthorities, fetchAttestation, onPinChange, clockSkewMs, etc.) */
	pinningOptions?: Partial<Omit<IVerifyAndPinOptions, 'store'>> & { store?: IKeyPinningStore }
	/** Optional ECDSA private key used to sign outbound RSA/ECDH envelopes */
	senderSigningPrivateKey?: CryptoKey
	/** Optional ECDSA public key used to verify inbound RSA/ECDH envelope signatures. Configuring this key automatically enforces mandatory sender signature verification by default. */
	senderVerifyPublicKey?: CryptoKey
	/** Controls whether RSA/ECDH decryption rejects envelopes without a valid sender signature. Defaults to true whenever senderVerifyPublicKey is configured (and cannot be disabled under strict: true). */
	requireSenderSignature?: boolean
	/** Optional explicit recipient identifier bound into outbound sender signatures and enforced on inbound verification (defaults to recipient public-key fingerprint) */
	recipientId?: string
	/** Optional TTL (in milliseconds) stamped as signatureExpiresAt = signedAt + signatureTtlMs on outbound signed envelopes */
	signatureTtlMs?: number
	/** Optional maximum allowed age (in milliseconds) for inbound signed envelopes (now - signedAt <= maxSignatureAgeMs + signatureClockSkewMs) */
	maxSignatureAgeMs?: number
	/** Optional clock skew tolerance (in milliseconds) for signature freshness validation (defaults to 300,000ms / 5 minutes) */
	signatureClockSkewMs?: number
	/** Optional reference epoch timestamp (ms) for deterministic signature freshness stamping/validation (defaults to Date.now()) */
	signatureNow?: number
}

export type ICWebCryptoAESCBCOptions = IBaseEncryptionProviderOptions

export interface IDerivedCBCKeys {
	encKey: CryptoKey
	macKey: CryptoKey
	salt?: string
	kdf?: string
	iter?: number
	keyId?: string
}

/**
 * Options controlling deterministic AAD URL normalization.
 */
export interface INormalizeUrlOptions {
	/**
	 * Explicit list of query parameter names (case-insensitive) to strip during AAD URL normalization.
	 * Supports trailing `*` prefix wildcards (e.g. `'utm_*'`).
	 * By default, all query parameters (including `cb`, `timestamp`, `_`, and `_t`) are preserved.
	 */
	stripQueryParams?: readonly string[] | ReadonlySet<string>
}

/**
 * Shared runtime envelope, AAD, strict-validation, and error-handling options
 * common to both per-call `IEncryptionContext` and provider-level `IProviderEncryptionOptions`.
 */
export interface IEncryptionOperationOptions extends IBaseEncryptionProviderOptions {
	/** Secret key, passphrase, CryptoKey, key pair, or async key provider function */
	key?: TCbcKeyProvider | IKeyPair
	/**
	 * Whether to bind the request context (HTTP method and canonical normalized URL as `req:${method}:${normalizedUrl}`) into AEAD Authenticated Additional Data (AAD) on outer transport payloads.
	 * Defaults to false (opt-in). When enabled (true), mitigates replay and cross-endpoint confusion attacks on outer transport envelopes.
	 * Decoupled from persistent record/field envelopes to ensure safe GET vs POST/PUT interoperability.
	 */
	bindRequestContextAad?: boolean
	/**
	 * Explicit list of query parameter names (case-insensitive, supports trailing `*` prefixes such as `'utm_*'`)
	 * to strip during request-context AAD URL normalization.
	 * Defaults to undefined (all query parameters including `cb`, `timestamp`, `_`, and `_t` are preserved).
	 */
	aadStripQueryParams?: string[]
	/** Whitelist of specific field names to encrypt/decrypt (e.g. ['name', 'surname']). Any unlisted field remains plaintext. */
	fields?: string[]
	/** Whitelist of field names permitted to remain unencrypted in strict mode without triggering security violations (e.g. ['id', '_id']). */
	unencryptedFields?: string[]
	/**
	 * Enforces strict encryption validation. When true:
	 * 1. Any field in `fields` that is NOT an encrypted envelope triggers a decryption error.
	 * 2. Envelope algorithm MUST match `allowedAlgorithms` (defaults to ['AES-GCM']).
	 * 3. Envelope `kid` (if present) MUST match `allowedKids`.
	 */
	strict?: boolean
	/**
	 * Hook invoked whenever decryption fails for an individual field or row.
	 * Can return a fallback cell value (e.g. sentinel or marker), or string/boolean.
	 */
	onDecryptError?: ((info: IDecryptErrorInfo) => unknown) | boolean | string
	/**
	 * Authenticated Additional Data (AAD) bound to the ciphertext to prevent field/record swapping.
	 * Can be static string/buffer or dynamic callback evaluated per record and field.
	 */
	aad?: string | Uint8Array | ArrayBuffer | ((record: Record<string, unknown> | undefined, field: string) => string | Uint8Array | ArrayBuffer)
	/** Sibling record fields to deterministically bind into AEAD additional data (e.g. ['contact_id', 'version']) */
	aadFields?: string[]
	/** Optional base AAD prefix when aadFields or dynamic aad is enabled */
	baseAad?: string
	/** Whether to encrypt/decrypt individual values while preserving JSON keys (default: true) */
	valueEncryption?: boolean
	/** Optional public key for asymmetric providers */
	publicKey?: CryptoKey
	/** Optional private key for asymmetric providers */
	privateKey?: CryptoKey
	/** Optional recipient public key for asymmetric/hybrid encryption */
	recipientPublicKey?: CryptoKey
	/** Optional recipient private key for asymmetric/hybrid decryption */
	recipientPrivateKey?: CryptoKey
	/** Elliptic curve name for ECDH ('P-256' | 'P-384' | 'P-521') */
	curve?: 'P-256' | 'P-384' | 'P-521'
}

export interface IEncryptionContext extends IEncryptionOperationOptions {
	url?: string
	method?: string
	isServer?: boolean
}

/**
 * Context options for single scalar field encryption/decryption with bound AAD.
 */
export interface IFieldEncryptionContext extends Omit<IEncryptionContext, 'aadFields'> {
	/** Record identifier to bind into AAD */
	recordId?: string | number
	/** Target field name being encrypted/decrypted */
	fieldName?: string
	/** Sibling record fields (map or array of keys) to deterministically bind into AEAD */
	aadFields?: Record<string, unknown> | string[]
	/** Optional base AAD prefix */
	baseAad?: string
}

export interface IEncryptionProvider {
	encrypt(data: unknown, options?: IEncryptionContext): Promise<unknown>
	decrypt(payload: unknown, options?: IEncryptionContext): Promise<unknown>
	/** Encrypts a single scalar value with contextual AAD binding */
	encryptField?(value: unknown, context?: IFieldEncryptionContext): Promise<IEncryptedPayload>
	/** Decrypts a single scalar field envelope with contextual AAD */
	decryptField?(envelope: IEncryptedPayload, context?: IFieldEncryptionContext): Promise<unknown>
	/** Computes deterministic HMAC-SHA256 blind index hash */
	computeBlindIndex?(value: unknown, hmacKey?: CryptoKey | TKeyProvider): Promise<string>
	warmupKey?(options?: IEncryptionContext): Promise<void>
	isEncrypted?(payload: unknown): boolean
	setDefaultKey?(key: TKeyProvider | IKeyPair): void
	setKeyring?(keys: Record<string, TKeyProvider | IKeyPair>, activeKid?: string): void
	getKeyring?(): Record<string, TKeyProvider | IKeyPair> | undefined
	setActiveKid?(kid: string): void
	getActiveKid?(): string | undefined
	clearKeys?(): void
	dispose?(): void
	[Symbol.dispose]?(): void
	[Symbol.asyncDispose]?(): Promise<void>
}

export interface IProviderEncryptionOptions extends IEncryptionOperationOptions {
	/** Enable or disable encryption */
	enabled?: boolean
	/**
	 * Whether decryption is permitted during Server-Side Rendering (SSR).
	 * In an End-to-End (E2E) zero-trust model, defaults to false to prevent
	 * plaintext data in server memory or SSR payloads.
	 */
	decryptOnSSR?: boolean
	/** Whether to defer row/item decryption to active page rendering in DataProviders */
	lazy?: boolean
	/**
	 * When enabled (true) with offline queueing, encrypts binary/FormData payloads
	 * at rest before persisting into IndexedDB/storage, and decrypts them upon flush.
	 */
	encryptBinary?: boolean
	/**
	 * Controls HMAC-SHA256 search indexing behavior.
	 * Set to `false` to disable search-index token generation even when `hmacKey` or field lists are present.
	 * Fields to index must still be explicitly declared via `blindIndexFields` and/or `trigramFields` —
	 * setting `searchIndex: true` or `hmacKey` alone never auto-indexes every field in `fields`.
	 */
	searchIndex?: boolean
	/**
	 * Explicit opt-in list or per-field keyring/column map of encrypted fields for deterministic
	 * HMAC-SHA256 blind-index (`*_bidx`) equality tokens (`==`, `!=`, `in`, `nin`).
	 * - `string[]`: Derives a keyring from `hmacKey` and builds `${field}_bidx` configs strictly for these fields.
	 * - `Record<string, IBlindIndexFieldConfig | IBlindIndexKeyring>`: Explicit per-field keyring/column map.
	 * Unlisted encrypted fields remain pure randomized AEAD ciphertext with zero blind-index tokens.
	 */
	blindIndexFields?: string[] | Record<string, IBlindIndexFieldConfig | IBlindIndexKeyring>
	/**
	 * Explicit opt-in list or per-field keyring/column map of encrypted fields for HMAC-SHA256
	 * trigram (`*_trigrams`) substring search tokens (`contains`, `like`).
	 * - `string[]`: Derives a keyring from `hmacKey` and builds `${field}_trigrams` configs strictly for these fields.
	 * - `Record<string, ITrigramFieldConfig | IBlindIndexKeyring>`: Explicit per-field keyring/column map.
	 * Unlisted encrypted fields remain pure randomized AEAD ciphertext with zero trigram tokens.
	 */
	trigramFields?: string[] | Record<string, ITrigramFieldConfig | IBlindIndexKeyring>
	/**
	 * Explicitly permits sending plaintext filters for encrypted fields in outbound server queries
	 * when no searchable encryption rewrite configuration is available (in non-strict mode).
	 * Defaults to false (fail-closed: throws ERR_ENCRYPTED_FILTER_PLAINTEXT_LEAK).
	 */
	allowPlaintextServerFilter?: boolean
	/**
	 * Explicitly permits forwarding server-side sort clauses on unindexed encrypted fields
	 * (in non-strict mode). Defaults to false (fail-closed: throws ERR_ENCRYPTED_SORT_UNSUPPORTED).
	 * Encrypted fields configured with `rangeBuckets` / `shadowBuckets` are automatically rewritten
	 * to their coarse bucket column instead of forwarding raw ciphertext sorts.
	 */
	allowPlaintextServerSort?: boolean
	/**
	 * Whether to allow matching against unscoped legacy blind index tokens (without field domain separation).
	 * Defaults to false for security (prevents cross-field and equality-vs-trigram token collisions).
	 */
	allowLegacyUnscopedTokens?: boolean
	/**
	 * When enabled, maintains an in-memory decrypted row cache to evaluate local client-side filters
	 * on encrypted fields directly without requiring blind indexing.
	 */
	decryptedCache?: boolean
	/**
	 * Maximum number of decrypted rows retained in the bounded LRU cache when `decryptedCache` is enabled.
	 * Defaults to 5000. Datasets exceeding this limit are still filtered, sorted, and paginated accurately
	 * via on-the-fly chunked decryption without exceeding the cache bound.
	 */
	maxDecryptedCacheSize?: number
	/** Target locale for case conversion (e.g. 'tr', 'az', 'en', etc.) */
	locale?: string
	/** When true, folds non-ASCII and accented characters to their standard ASCII equivalents */
	asciiFold?: boolean
	/** Custom normalizer callback for domain- or script-specific character transforms */
	normalizer?: (value: string) => string
	/** Stable identifier for a custom normalizer callback (used in scheme versioning) */
	normalizerId?: string
	/** Optional schema or token version identifier for blind-index query rewriting */
	tokenVersion?: string | number
	/** Optional version tag prefix for blind-index query rewriting */
	versionTag?: string | boolean
	/** Historical token versions/configs to also emit when rewriting encrypted filters */
	previousVersions?: Array<string | number | import('./search').IBlindIndexVersionConfig>
	/** Expected persisted token scheme identifier; throws ERR_BIDX_SCHEME_MISSING or ERR_BIDX_SCHEME_MISMATCH on absence/divergence */
	expectedTokenScheme?: string | null
	/** Persisted token scheme identifier read from storage (e.g. `*_bidx_scheme`); validated fail-closed on outbound queries */
	persistedTokenScheme?: string | null
	/** When true, requires an explicit `expectedTokenScheme` or `persistedTokenScheme` on outbound encrypted filter rewrites */
	requireTokenScheme?: boolean
	/** Explicit migration opt-out permitting precomputed encrypted rows without `*_scheme` metadata in `CSearchIndex` (default: false -> throws ERR_BIDX_SCHEME_MISSING at query time) */
	allowUntaggedLegacyTokens?: boolean
	/**
	 * Deterministic Shadow-Bucket Range Index configuration across encrypted numeric or date columns.
	 * Security note: reveals bucket frequency distributions and order relations (not IND-CPA / not zero-leakage).
	 * Avoid narrow steps or high-sensitivity fields (`salary`, `age`, `birthDate`, `creditScore`) unless using broad bands (`$25,000+` / `'year'`).
	 */
	rangeBuckets?: Record<string, TRangeBucketConfig>
	/** Alias for rangeBuckets */
	shadowBuckets?: Record<string, TRangeBucketConfig>
	/** Explicit opt-in to allow range bucketing on high-sensitivity fields */
	allowSensitiveBucket?: boolean
	/** Schema/configuration-driven range bucket security policy override */
	rangeBucketPolicy?: IRangeBucketPolicyOverride
	/**
	 * Set to true if API endpoints or data sources return pre-encrypted ciphertext envelopes.
	 * When true, DataProviders decrypt search fields during ingest to populate CSearchIndex.
	 */
	preEncrypted?: boolean
	/**
	 * Minimum post-normalization character length for trigram substring searches (default: 3; effective trigram floor: 3).
	 * Enforced after NFKC, trimming, case/locale/ASCII folding, and custom `normalizer`:
	 * client providers defer shorter queries to post-decryption verification, while server query rewriting rejects them with `ERR_TRIGRAM_QUERY_TOO_SHORT`.
	 */
	minSearchLength?: number
	/** Strict cryptographic algorithm identifier (defaults to `EEncryptionAlgorithm.AES_GCM` / `'AES-GCM'`) */
	algorithm?: TProviderEncryptionAlgorithm
	/** Custom cipher adapter implementing IEncryptionProvider (e.g. CRSAEncryptionProvider, CECDHEncryptionProvider, CWebCryptoAESCBCProvider) */
	customProvider?: IEncryptionProvider
	/** Whether to use synchronous Node.js crypto provider (CNodeCryptoEncryptionProvider) */
	sync?: boolean
}
