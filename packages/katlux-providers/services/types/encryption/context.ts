import type { IEncryptedPayload, TKeyProvider, IDecryptErrorInfo } from './envelope'
import type { IKeyPair, IKeyPinningStore, IVerifyAndPinOptions } from './keyring'
import type { TRangeBucketConfig } from './search'
import type { TEncryptionAlgorithm, TKdfStrategy, TKdfHash } from './algorithms'

export interface IEncryptionContext {
	url?: string
	method?: string
	isServer?: boolean
	/** Whether to bind the request context (URL and method as `req:${method}:${normalizedUrl}`) into AEAD Authenticated Additional Data (AAD) for outer transport envelopes. Defaults to false (opt-in). */
	bindRequestContextAad?: boolean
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
	/** Whitelist of permitted cryptographic algorithms (e.g. ['AES-GCM']). Defaults to ['AES-GCM'] in strict mode. */
	allowedAlgorithms?: TEncryptionAlgorithm[]
	/** Whitelist of allowed Key Identifiers (kid). */
	allowedKids?: string[]
	/** Built-in Keyring dictionary mapping Key Identifiers (kid) to keys or key provider functions */
	keys?: Record<string, TKeyProvider | IKeyPair>
	/** Active key identifier from `keys` to use for all outbound encryption operations */
	activeKid?: string
	/**
	 * Hook invoked whenever decryption fails for an individual field or row.
	 * Can return a fallback cell value (e.g. sentinel or marker), or string/boolean.
	 */
	onDecryptError?: ((info: IDecryptErrorInfo) => any) | boolean | string
	key?: TKeyProvider | IKeyPair
	/** Optional Key Identifier for multi-role key routing and rotation */
	kid?: string
	keyId?: string
	/**
	 * Authenticated Additional Data (AAD) bound to the ciphertext to prevent field/record swapping.
	 * Can be static string/buffer or dynamic callback evaluated per record and field.
	 */
	aad?: string | Uint8Array | ArrayBuffer | ((record: any, field: string) => string | Uint8Array | ArrayBuffer)
	/** Sibling record fields to deterministically bind into AEAD additional data (e.g. ['contact_id', 'version']) */
	aadFields?: string[]
	/** Optional base AAD prefix when aadFields or dynamic aad is enabled */
	baseAad?: string
	/** Whether to encrypt/decrypt individual values while preserving JSON keys (default: true) */
	valueEncryption?: boolean
	// Asymmetric provider overrides (passed through options):
	publicKey?: CryptoKey
	privateKey?: CryptoKey
	recipientPublicKey?: CryptoKey
	recipientPrivateKey?: CryptoKey
	curve?: 'P-256' | 'P-384' | 'P-521'
	// KDF overrides:
	kdf?: TKdfStrategy
	kdfSalt?: string | Uint8Array | ArrayBuffer
	kdfIterations?: number
	kdfHash?: TKdfHash
	info?: string | Uint8Array | ArrayBuffer
	/** Whether to allow legacy insecure KDF ('none' / raw SHA-256) when strict mode is active. Defaults to false. */
	allowInsecureKdf?: boolean
	/** Maximum allowable PBKDF2 iterations during decryption (default: 1,000,000). Envelopes exceeding this ceiling are rejected with ERR_EXCESSIVE_KDF_ITERATIONS. */
	maxAllowedIterations?: number
	/** Maximum distinct uncached PBKDF2 salt derivations permitted per batch/call (default: 5 in strict mode; queued up to safety cap in non-strict mode). */
	maxSaltDerivations?: number
	/** Explicitly allows legacy fallback decryption without AAD when an envelope omits AAD or sets `aad: false` in non-strict mode. Defaults to false. */
	allowUnboundAadFallback?: boolean
	/** Optional key-pinning store for Trust On First Use (TOFU) public key verification in asymmetric providers */
	pinningStore?: IKeyPinningStore
	/** Entity / peer identifier used when pinning or verifying recipient public keys (defaults to resolved kid/keyId if omitted) */
	pinEntityId?: string
	/** Additional options forwarded to CKeyManager.verifyAndPinKey (trustedAuthorities, fetchAttestation, onPinChange, clockSkewMs, etc.) */
	pinningOptions?: Partial<Omit<IVerifyAndPinOptions, 'store'>> & { store?: IKeyPinningStore }
	/** Optional ECDSA private key used to sign outbound RSA/ECDH envelopes */
	senderSigningPrivateKey?: CryptoKey
	/** Optional ECDSA public key used to verify inbound RSA/ECDH envelope signatures */
	senderVerifyPublicKey?: CryptoKey
	/** When true, RSA/ECDH decryption rejects envelopes without a valid sender signature */
	requireSenderSignature?: boolean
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
	aadFields?: Record<string, any> | string[]
	/** Optional base AAD prefix */
	baseAad?: string
}

export interface IEncryptionProvider {
	encrypt(data: any, options?: IEncryptionContext): Promise<IEncryptedPayload | any>
	decrypt(payload: IEncryptedPayload | any, options?: IEncryptionContext): Promise<any>
	/** Encrypts a single scalar value with contextual AAD binding */
	encryptField?(value: any, context?: IFieldEncryptionContext): Promise<IEncryptedPayload>
	/** Decrypts a single scalar field envelope with contextual AAD */
	decryptField?(envelope: IEncryptedPayload, context?: IFieldEncryptionContext): Promise<any>
	/** Computes deterministic HMAC-SHA256 blind index hash */
	computeBlindIndex?(value: any, hmacKey?: CryptoKey | TKeyProvider): Promise<string>
	warmupKey?(options?: IEncryptionContext): Promise<void>
	isEncrypted?(payload: any): boolean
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

export interface IProviderEncryptionOptions {
	/** Enable or disable encryption */
	enabled?: boolean
	/** Secret key, passphrase, CryptoKey, key pair, or async key provider function */
	key?: TKeyProvider | IKeyPair
	/** Built-in Keyring dictionary mapping Key Identifiers (kid) to keys or key provider functions */
	keys?: Record<string, TKeyProvider | IKeyPair>
	/** Active key identifier from `keys` to use for all outbound encryption operations */
	activeKid?: string
	/** Optional Key Identifier for multi-role key routing and key rotation */
	kid?: string
	keyId?: string
	/**
	 * Authenticated Additional Data (AAD) bound to the ciphertext to prevent field/record swapping.
	 * Can be static string/buffer or dynamic callback evaluated per record and field.
	 */
	aad?: string | Uint8Array | ArrayBuffer | ((record: any, field: string) => string | Uint8Array | ArrayBuffer)
	/** Sibling record fields to deterministically bind into AEAD additional data (e.g. ['contact_id', 'version']) */
	aadFields?: string[]
	/** Optional base AAD prefix when aadFields or dynamic aad is enabled */
	baseAad?: string
	/**
	 * Whether to bind the request context (HTTP method and canonical normalized URL as `req:${method}:${normalizedUrl}`) into AEAD Authenticated Additional Data (AAD) on outer transport payloads.
	 * Defaults to false (opt-in). When enabled (true), mitigates replay and cross-endpoint confusion attacks on outer transport envelopes.
	 * Decoupled from persistent record/field envelopes to ensure safe GET vs POST/PUT interoperability.
	 */
	bindRequestContextAad?: boolean
	/**
	 * Whether decryption is permitted during Server-Side Rendering (SSR).
	 * In an End-to-End (E2E) zero-trust model, defaults to false to prevent
	 * plaintext data in server memory or SSR payloads.
	 */
	decryptOnSSR?: boolean
	/** Whether to encrypt/decrypt individual values while preserving JSON object keys (default: true) */
	valueEncryption?: boolean
	/** Whether to defer row/item decryption to active page rendering in DataProviders */
	lazy?: boolean
	/** Whitelist of specific field names to encrypt/decrypt (e.g. ['name', 'surname']). Any unlisted field remains plaintext. */
	fields?: string[]
	/** Whitelist of field names permitted to remain unencrypted in strict mode without triggering security violations (e.g. ['id', '_id']). */
	unencryptedFields?: string[]
	/**
	 * When enabled (true) with offline queueing, encrypts binary/FormData payloads
	 * at rest before persisting into IndexedDB/storage, and decrypts them upon flush.
	 */
	encryptBinary?: boolean
	/**
	 * Enforces strict encryption validation. When true:
	 * 1. Any field in `fields` that is NOT an encrypted envelope triggers a decryption error.
	 * 2. Envelope algorithm MUST match `allowedAlgorithms` (defaults to ['AES-GCM']).
	 * 3. Envelope `kid` (if present) MUST match `allowedKids`.
	 */
	strict?: boolean
	/** Whitelist of permitted cryptographic algorithms (e.g. ['AES-GCM']). Defaults to ['AES-GCM'] in strict mode. */
	allowedAlgorithms?: TEncryptionAlgorithm[]
	/** Whitelist of allowed Key Identifiers (kid). */
	allowedKids?: string[]
	/**
	 * Hook invoked whenever decryption fails for an individual field or row.
	 * Can return a fallback cell value (e.g. sentinel or marker), or string/boolean.
	 */
	onDecryptError?: ((info: IDecryptErrorInfo) => any) | boolean | string
	/** Enable HMAC-SHA256 blind indexing and trigram search index on encrypted fields for local DataProviders */
	searchIndex?: boolean
	/**
	 * Explicitly permits sending plaintext filters for encrypted fields in outbound server queries
	 * when no searchable encryption rewrite configuration is available (in non-strict mode).
	 * Defaults to false (fail-closed: throws ERR_ENCRYPTED_FILTER_PLAINTEXT_LEAK).
	 */
	allowPlaintextServerFilter?: boolean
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
	/** Expected persisted token scheme identifier; throws ERR_BIDX_SCHEME_MISMATCH on divergence */
	expectedTokenScheme?: string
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
	/**
	 * Set to true if API endpoints or data sources return pre-encrypted ciphertext envelopes.
	 * When true, DataProviders decrypt search fields during ingest to populate CSearchIndex.
	 */
	preEncrypted?: boolean
	/**
	 * Dedicated HMAC key for search indexing and blind index computation.
	 * Required when searchIndex is enabled. Must never default to or share the AES data encryption key.
	 */
	hmacKey?: TKeyProvider
	/** Minimum query length for trigram substring searches (default: 3). Queries shorter than this use fallback verification. */
	minSearchLength?: number
	/** Cryptographic algorithm identifier (defaults to 'AES-GCM') */
	algorithm?: TEncryptionAlgorithm
	/** Custom cipher adapter implementing IEncryptionProvider (e.g. CRSAEncryptionProvider, CECDHEncryptionProvider, CWebCryptoAESCBCProvider) */
	customProvider?: IEncryptionProvider
	/** Whether to use synchronous Node.js crypto provider (CNodeCryptoEncryptionProvider) */
	sync?: boolean
	/**
	 * Key Derivation Function strategy ('none' | 'pbkdf2' | 'hkdf'). Defaults to 'pbkdf2'.
	 * - 'pbkdf2': Recommended for human passphrases/passwords (OWASP recommended with work factor iterations).
	 * - 'hkdf': For deriving subkeys from high-entropy cryptographic keys or secrets (not for low-entropy human passwords).
	 * - 'none': Direct key import for raw high-entropy 256-bit symmetric keys or CryptoKeys.
	 */
	kdf?: TKdfStrategy
	/**
	 * Number of PBKDF2 iterations for cipher key derivation and CSearchIndex blind-index HMAC derivation
	 * (default: 310,000 per OWASP recommendation).
	 * Edge/serverless runtimes such as Cloudflare Workers cap WebCrypto PBKDF2 at 100,000 iterations and will throw
	 * NotSupportedError on the server unless lowered (e.g., `100_000`) or `kdf: 'hkdf'` is used for high-entropy secrets.
	 */
	kdfIterations?: number
	/** Hash algorithm for PBKDF2 or HKDF ('SHA-256' | 'SHA-512', default: 'SHA-256') */
	kdfHash?: TKdfHash
	/** Optional static salt for KDF. If omitted, a cryptographically secure random salt is generated and included in the envelope. */
	kdfSalt?: string | Uint8Array | ArrayBuffer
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
	/** Optional context/info string or buffer for HKDF key derivation */
	info?: string | Uint8Array | ArrayBuffer
	/** Whether to allow legacy insecure KDF ('none' / raw SHA-256) when strict mode is active. Defaults to false. */
	allowInsecureKdf?: boolean
	/** Maximum allowable PBKDF2 iterations during decryption (default: 1,000,000). Envelopes exceeding this ceiling are rejected with ERR_EXCESSIVE_KDF_ITERATIONS. */
	maxAllowedIterations?: number
	/** Maximum distinct uncached PBKDF2 salt derivations permitted per batch/call (default: 5 in strict mode; queued up to safety cap in non-strict mode). */
	maxSaltDerivations?: number
	/** Explicitly allows legacy fallback decryption without AAD when an envelope omits AAD or sets `aad: false` in non-strict mode. Defaults to false. */
	allowUnboundAadFallback?: boolean
	/** Optional key-pinning store for Trust On First Use (TOFU) public key verification in asymmetric providers */
	pinningStore?: IKeyPinningStore
	/** Entity / peer identifier used when pinning or verifying recipient public keys (defaults to resolved kid/keyId if omitted) */
	pinEntityId?: string
	/** Additional options forwarded to CKeyManager.verifyAndPinKey (trustedAuthorities, fetchAttestation, onPinChange, clockSkewMs, etc.) */
	pinningOptions?: Partial<Omit<IVerifyAndPinOptions, 'store'>> & { store?: IKeyPinningStore }
	/** Optional ECDSA private key used to sign outbound RSA/ECDH envelopes */
	senderSigningPrivateKey?: CryptoKey
	/** Optional ECDSA public key used to verify inbound RSA/ECDH envelope signatures */
	senderVerifyPublicKey?: CryptoKey
	/** When true, RSA/ECDH decryption rejects envelopes without a valid sender signature */
	requireSenderSignature?: boolean
}
