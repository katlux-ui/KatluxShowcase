import type { IEncryptedPayload, TRawKey, TKeyProvider } from './envelope'
import type { TEncryptionAlgorithm, TKdfHash } from './algorithms'

/**
 * Public and private key pair container for asymmetric / hybrid encryption providers (RSA, ECDH).
 */
export interface IKeyPair {
	publicKey: CryptoKey
	privateKey: CryptoKey
}

/**
 * Pre-derived symmetric key pair container for authenticated AES-CBC + HMAC-SHA-256 providers.
 */
export interface ICbcKeyPair {
	encKey: CryptoKey
	macKey: CryptoKey
}

/**
 * Accepted key provider union for authenticated AES-CBC + HMAC-SHA-256 providers.
 */
export type TCbcKeyProvider =
	| TKeyProvider
	| ICbcKeyPair
	| (() => TRawKey | ICbcKeyPair | Promise<TRawKey | ICbcKeyPair>)

/**
 * Represents a key wrapped by a key-encrypting key (KEK) using AES-KW or asymmetric wrapping.
 */
export interface IWrappedKey {
	wrappedKey: string
	alg: TEncryptionAlgorithm
}

/**
 * Options for Key Derivation Functions (PBKDF2 / HKDF) in CKeyManager and encryption providers.
 */
export interface IKDFOptions {
	kdf: 'pbkdf2' | 'hkdf'
	salt?: Uint8Array | ArrayBuffer | string
	iterations?: number
	maxAllowedIterations?: number
	hash?: TKdfHash
	info?: string | Uint8Array | ArrayBuffer
	keyLength?: 128 | 256
	extractable?: boolean
}

/**
 * Options for deriving a key from an existing CryptoKey secret via HKDF.
 */
export interface IHKDFFromSecretOptions {
	salt?: Uint8Array | ArrayBuffer | string
	hash?: TKdfHash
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
 * Result container for symmetric key derivation (`CKeyManager.deriveKey`).
 * Includes the resolved `iterations` count when `kdf: 'pbkdf2'` is used.
 */
export interface IDerivedKeyResult {
	key: CryptoKey
	salt: string
	iterations?: number
}

/**
 * Result container for PBKDF2 symmetric key derivation (`CKeyManager.deriveKey` with `kdf: 'pbkdf2'`).
 */
export interface IPbkdf2DerivedKeyResult {
	key: CryptoKey
	salt: string
	iterations: number
}

/**
 * Result container for domain-separated key derivation.
 */
export interface IDomainDerivedKeys {
	authKey: CryptoKey
	encryptionKey: CryptoKey
	salt: string
	/** Resolved PBKDF2 iteration count used during Stage 1 stretching. */
	iterations: number
}

/**
 * Configuration options for domain-separated key derivation.
 */
export interface IDeriveAuthAndEncryptionOptions {
	iterations?: number
	maxAllowedIterations?: number
	hash?: TKdfHash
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

// ── Cryptographic Key Pinning & Reset Attestation Protocol ───────────────────

/**
 * Stored cryptographic public key pin record.
 */
export interface IKeyPin {
	/** Unique identifier of the peer / entity */
	entityId: string
	/** Deterministic public key fingerprint formatted as `SHA256:<base64url>` */
	fingerprint: string
	/** Timestamp (epoch ms) when this pin was established */
	pinnedAt: number
	/** Last accepted reset sequence number (0 for initial TOFU pin) */
	attestationSequence: number
}

/**
 * Storage adapter interface for public key pinning records.
 */
export interface IKeyPinningStore {
	/**
	 * Retrieves an existing key pin for the specified entityId, or null if none exists.
	 */
	get(entityId: string): Promise<IKeyPin | null>

	/**
	 * Atomic compare-and-set: writes only if current pinned fingerprint equals expectedFingerprint (null = no pin).
	 * Returns true if the record was written/updated, false if condition failed.
	 */
	compareAndSet(entityId: string, expectedFingerprint: string | null, next: IKeyPin): Promise<boolean>

	/**
	 * Removes a pinned entity key record.
	 */
	delete(entityId: string): Promise<void>

	/**
	 * Clears all key pins in the store.
	 */
	clear(): Promise<void>
}

/**
 * Unsigned key-reset attestation payload.
 */
export interface IKeyResetAttestation {
	/** Schema version, strictly 1 */
	version: 1
	/** Unique identifier of the entity whose key is being replaced */
	entityId: string
	/** Currently pinned public key fingerprint */
	oldFingerprint: string
	/** Newly issued public key fingerprint */
	newFingerprint: string
	/** Strictly increasing sequence number per entity */
	sequence: number
	/** Timestamp (epoch ms) when attestation was created */
	issuedAt: number
	/** Timestamp (epoch ms) when attestation expires */
	expiresAt: number
	/** Public key fingerprint of the signing recovery authority */
	authorityFingerprint: string
	/** Optional human-readable or audit reason for reset */
	reason?: string
}

/**
 * Digitally signed key-reset attestation.
 */
export interface ISignedKeyResetAttestation {
	/** Canonical attestation payload */
	attestation: IKeyResetAttestation
	/** Base64-encoded ECDSA P-256 signature */
	signature: string
}

/**
 * Audit event dispatched when a public key pin is created or updated.
 */
export interface IKeyPinChangeEvent {
	/** Identifier of the entity */
	entityId: string
	/** Previous pinned fingerprint, or null on initial TOFU */
	previousFingerprint: string | null
	/** New pinned fingerprint */
	newFingerprint: string
	/** Sequence number (0 for TOFU, > 0 for attested resets) */
	sequence: number
	/** Type of change */
	type: 'tofu' | 'attested_reset'
	/** Epoch timestamp in ms */
	timestamp: number
}

/**
 * Authority input type for verifyAndPinKey: CryptoKey, key object with fingerprint, Record, or Map.
 */
export type TTrustedAuthorities =
	| Array<CryptoKey | { key: CryptoKey; fingerprint?: string }>
	| Record<string, CryptoKey>
	| Map<string, CryptoKey>

/**
 * Options for CKeyManager.verifyAndPinKey.
 */
export interface IVerifyAndPinOptions {
	/** Storage adapter for persisting key pins */
	store: IKeyPinningStore
	/** Provisioned out-of-band authority public keys */
	trustedAuthorities: TTrustedAuthorities
	/** Optional resolver for fetching signed reset attestation when pin mismatch occurs */
	fetchAttestation?: (
		entityId: string,
		oldFingerprint: string,
		newFingerprint: string
	) => Promise<ISignedKeyResetAttestation | null | undefined>
	/** Allowed clock skew in milliseconds (defaults to 5 minutes = 300,000ms) */
	clockSkewMs?: number
	/** Maximum allowable validity window between issuedAt and expiresAt (defaults to 7 days = 604,800,000ms) */
	maxExpirationWindowMs?: number
	/** Current epoch timestamp in ms (defaults to Date.now(), useful for testing) */
	now?: number
	/** Audit hook invoked whenever a pin is created or modified */
	onPinChange?: (event: IKeyPinChangeEvent) => unknown
}

/**
 * Verification result returned by CKeyManager.verifyAndPinKey.
 */
export interface IVerifyAndPinResult {
	/** True if the key is trusted and pinned */
	trusted: boolean
	/** True if this is the first contact (Trust On First Use) */
	firstUse?: boolean
	/** True if a key-reset attestation was verified to update an existing pin */
	resetVerified?: boolean
	/** Public key fingerprint of the verified key */
	fingerprint: string
}
