export interface IEncryptedPayload {
	__encrypted: true
	ciphertext: string
	alg: string
	iv?: string
	salt?: string
	kdf?: string
	iter?: number
	tag?: string
	wrappedKey?: string
	sharedKey?: boolean
	epk?: JsonWebKey
	/** Optional Key Identifier for role-based key routing and key rotation */
	kid?: string
	/** True if AEAD additionalData was bound during encryption */
	aad?: boolean
}


export type TRawKey = string | CryptoKey | Uint8Array | ArrayBuffer
export type TKeyProvider = TRawKey | (() => TRawKey | Promise<TRawKey>)

export interface IDecryptErrorInfo {
	record: any
	field: string
	value: any
	error: Error
	index?: number
}

export const DECRYPT_ERROR_SENTINEL = Symbol.for('katlux.decrypt_error')

export interface IEncryptionContext {
	url?: string
	method?: string
	isServer?: boolean
	/** Whether to bind the request context (URL and method as `req:${method}:${url}`) into AEAD Authenticated Additional Data (AAD) */
	bindRequestContextAad?: boolean
	/** Whitelist of specific field names to encrypt/decrypt (e.g. ['name', 'surname']). Any unlisted field remains plaintext. */
	fields?: string[]
	/**
	 * Enforces strict encryption validation. When true:
	 * 1. Any field in `fields` that is NOT an encrypted envelope triggers a decryption error.
	 * 2. Envelope algorithm MUST match `allowedAlgorithms` (defaults to ['AES-GCM']).
	 * 3. Envelope `kid` (if present) MUST match `allowedKids`.
	 */
	strict?: boolean
	/** Whitelist of permitted cryptographic algorithms (e.g. ['AES-GCM']). Defaults to ['AES-GCM'] in strict mode. */
	allowedAlgorithms?: string[]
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
	/** Internal flag indicating that key derivation has already been warmed for this batch */
	_warmedKey?: any
	/** Whether to encrypt/decrypt individual values while preserving JSON keys (default: true) */
	valueEncryption?: boolean
	// Asymmetric provider overrides (passed through options):
	publicKey?: CryptoKey
	privateKey?: CryptoKey
	recipientPublicKey?: CryptoKey
	recipientPrivateKey?: CryptoKey
	curve?: 'P-256' | 'P-384' | 'P-521'
	// KDF overrides:
	kdf?: 'none' | 'pbkdf2' | 'hkdf'
	kdfSalt?: string | Uint8Array | ArrayBuffer
	kdfIterations?: number
	kdfHash?: 'SHA-256' | 'SHA-512'
	info?: string | Uint8Array | ArrayBuffer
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
	 * Whether to bind the request context (HTTP method and URL as `req:${method}:${url}`) into AEAD Authenticated Additional Data (AAD).
	 * Defaults to true when URL or method is provided in context, mitigating replay and cross-endpoint confusion attacks (BUG-015).
	 * Set to false to disable request context AAD binding.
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
	/**
	 * Enforces strict encryption validation. When true:
	 * 1. Any field in `fields` that is NOT an encrypted envelope triggers a decryption error.
	 * 2. Envelope algorithm MUST match `allowedAlgorithms` (defaults to ['AES-GCM']).
	 * 3. Envelope `kid` (if present) MUST match `allowedKids`.
	 */
	strict?: boolean
	/** Whitelist of permitted cryptographic algorithms (e.g. ['AES-GCM']). Defaults to ['AES-GCM'] in strict mode. */
	allowedAlgorithms?: string[]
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
	 * Set to true if API endpoints or data sources return pre-encrypted ciphertext envelopes.
	 * When true, DataProviders decrypt search fields during ingest to populate CSearchIndex.
	 */
	preEncrypted?: boolean
	/** Optional dedicated HMAC key for search indexing (defaults to encryption key if omitted) */
	hmacKey?: TKeyProvider
	/** Cryptographic algorithm identifier (defaults to 'AES-GCM') */
	algorithm?: 'AES-GCM' | string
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
	kdf?: 'none' | 'pbkdf2' | 'hkdf'
	/** Number of PBKDF2 iterations (default: 310,000 per OWASP recommendation) */
	kdfIterations?: number
	/** Hash algorithm for PBKDF2 or HKDF ('SHA-256' | 'SHA-512', default: 'SHA-256') */
	kdfHash?: 'SHA-256' | 'SHA-512'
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
}

/**
 * Public and private key pair container for asymmetric / hybrid encryption providers (RSA, ECDH).
 */
export interface IKeyPair {
	publicKey: CryptoKey
	privateKey: CryptoKey
}

/**
 * Represents a key wrapped by a key-encrypting key (KEK) using AES-KW or asymmetric wrapping.
 */
export interface IWrappedKey {
	wrappedKey: string
	alg: string
}

/**
 * Options for Key Derivation Functions (PBKDF2 / HKDF) in CKeyManager and encryption providers.
 */
export interface IKDFOptions {
	kdf: 'pbkdf2' | 'hkdf'
	salt?: Uint8Array | ArrayBuffer | string
	iterations?: number
	hash?: 'SHA-256' | 'SHA-512'
	info?: string | Uint8Array | ArrayBuffer
	keyLength?: 128 | 256
	extractable?: boolean
}

/**
 * Options for deriving a key from an existing CryptoKey secret via HKDF.
 */
export interface IHKDFFromSecretOptions {
	salt?: Uint8Array | ArrayBuffer | string
	hash?: 'SHA-256' | 'SHA-512'
	info?: string | Uint8Array | ArrayBuffer
	keyLength?: 128 | 256
	extractable?: boolean
}

/**
 * Structured organization access grant for role-based key sharing.
 */
export interface IAccessGrant {
	grantId: string
	accountId: string
	granteeUserId: string
	granterUserId: string
	wrappedKey: string
	expiresAt?: number
	permissions?: string[]
}

/**
 * Digitally signed access grant container with granter key fingerprint.
 */
export interface ISignedGrant {
	grant: IAccessGrant
	signature: string
	fingerprint: string
}

/**
 * Options for verifying access grant validity.
 */
export interface IVerifyGrantOptions {
	/** If true, checks whether grant.expiresAt is past the current timestamp */
	checkExpiry?: boolean
	/** Optional reference timestamp for expiration checking (defaults to Date.now()) */
	now?: number
}

/**
 * Result container for domain-separated key derivation.
 */
export interface IDomainDerivedKeys {
	authKey: CryptoKey
	encryptionKey: CryptoKey
	salt: string
}

/**
 * Configuration options for domain-separated key derivation.
 */
export interface IDeriveAuthAndEncryptionOptions {
	iterations?: number
	hash?: 'SHA-256' | 'SHA-512'
	authKeyLength?: 128 | 256
	encryptionKeyLength?: 128 | 256
	authAlgorithm?: 'HMAC' | 'AES-GCM'
	authInfo?: string
	encryptionInfo?: string
	extractable?: boolean
	/** Optional flag specifying whether encryptionKey should be extractable (defaults to extractable) */
	encryptionKeyExtractable?: boolean
}

/**
 * Options for re-keying an existing AES-GCM encrypted envelope.
 */
export interface IRekeyPayloadOptions {
	/** Original Authenticated Additional Data (AAD) bound to the envelope */
	aad?: string | Uint8Array | ArrayBuffer
	/** New AAD to bind to the re-encrypted envelope (defaults to options.aad) */
	newAad?: string | Uint8Array | ArrayBuffer
	/** New Key Identifier (kid) to associate with the re-encrypted envelope */
	newKid?: string
}

/**
 * Parameters for zero-knowledge client-side user keypair re-keying pipeline.
 */
export interface IRekeyKeypairParams {
	/** RSA-OAEP PKCS#8 private key envelope, encrypted under current KEK */
	encryptedPrivateKey: IEncryptedPayload
	/** ECDSA PKCS#8 signing private key envelope, encrypted under current KEK */
	encryptedSigningKey: IEncryptedPayload
	/** Current user master passphrase */
	currentPassphrase: string
	/** New user master passphrase */
	newPassphrase: string
	/** Current salt used for PBKDF2 stretching */
	currentSalt: string | Uint8Array
	/** KDF options for stretching current passphrase (defaults to 310,000 iterations, SHA-256) */
	kdfOptions?: IDeriveAuthAndEncryptionOptions
	/** Optional upgraded KDF options for stretching new passphrase (e.g. higher iteration count) */
	newKdfOptions?: IDeriveAuthAndEncryptionOptions
	/** Optional public keys to verify keypair consistency (RSA encrypt/decrypt roundtrip & ECDSA sign/verify) */
	publicKeys?: { encryption?: CryptoKey; signing?: CryptoKey }
	/** Optional AAD bound to current encryptedPrivateKey */
	privateKeyAad?: string | Uint8Array | ArrayBuffer
	/** Optional AAD bound to current encryptedSigningKey */
	signingKeyAad?: string | Uint8Array | ArrayBuffer
	/** Optional new AAD to bind to re-encrypted privateKey (defaults to privateKeyAad) */
	newPrivateKeyAad?: string | Uint8Array | ArrayBuffer
	/** Optional new AAD to bind to re-encrypted signingKey (defaults to signingKeyAad) */
	newSigningKeyAad?: string | Uint8Array | ArrayBuffer
}

/**
 * Result of zero-knowledge user keypair re-keying pipeline.
 */
export interface IRekeyedKeypairResult {
	/** RSA-OAEP private key re-encrypted under the new KEK */
	encryptedPrivateKey: IEncryptedPayload
	/** ECDSA signing private key re-encrypted under the new KEK */
	encryptedSigningKey: IEncryptedPayload
	/** Fresh Base64-encoded salt generated for the new passphrase */
	newSalt: string
	/** Fresh domain-separated subkeys derived from the new passphrase and new salt */
	newKeys: IDomainDerivedKeys
}






