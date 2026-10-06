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

export interface IEncryptionContext {
	url?: string
	method?: string
	isServer?: boolean
	/** Whether to bind the request context (URL and method as `req:${method}:${url}`) into AEAD Authenticated Additional Data (AAD) */
	bindRequestContextAad?: boolean
	/** Whitelist of specific field names to encrypt/decrypt (e.g. ['name', 'surname']). Any unlisted field remains plaintext. */
	fields?: string[]
	key?: TKeyProvider | IKeyPair
	/** Optional Key Identifier for multi-role key routing and rotation */
	kid?: string
	keyId?: string
	/** Authenticated Additional Data (AAD) bound to the ciphertext to prevent field/record swapping */
	aad?: string | Uint8Array | ArrayBuffer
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

export interface IEncryptionProvider {
	encrypt(data: any, options?: IEncryptionContext): Promise<IEncryptedPayload | any>
	decrypt(payload: IEncryptedPayload | any, options?: IEncryptionContext): Promise<any>
	warmupKey?(options?: IEncryptionContext): Promise<void>
	isEncrypted?(payload: any): boolean
	setDefaultKey?(key: TKeyProvider | IKeyPair): void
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
	/** Optional Key Identifier for multi-role key routing and key rotation */
	kid?: string
	keyId?: string
	/** Authenticated Additional Data (AAD) bound to the ciphertext to prevent field/record swapping */
	aad?: string | Uint8Array | ArrayBuffer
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
	/** Enable HMAC-SHA256 blind indexing and trigram search index on encrypted fields for local DataProviders */
	searchIndex?: boolean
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



