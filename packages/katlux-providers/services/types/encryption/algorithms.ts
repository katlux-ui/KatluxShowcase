/**
 * Cryptographic algorithm and key derivation function (KDF) typing for @katlux/providers.
 * Provides compile-time safety, strict autocompletion, and open extensibility.
 */

// ── KDF Strategies and Hash Functions ────────────────────────────────────────

/**
 * Key Derivation Function (KDF) strategies supported by Katlux providers:
 * - 'none': Direct key import (for high-entropy raw keys or CryptoKeys).
 * - 'pbkdf2': Password-Based Key Derivation Function 2 (OWASP standard for human passphrases).
 * - 'hkdf': HMAC-based Extract-and-Expand Key Derivation Function (for high-entropy cryptographic secrets).
 */
export type TKdfStrategy = 'none' | 'pbkdf2' | 'hkdf'

/**
 * Supported cryptographic hash functions for KDF key derivation (PBKDF2 / HKDF) and HMAC blind indexing.
 */
export type TKdfHash = 'SHA-256' | 'SHA-384' | 'SHA-512'

// ── Supported Algorithms by Subsystem ────────────────────────────────────────

/**
 * Runtime enum of canonical built-in cryptographic algorithms supported by Katlux encryption providers.
 * Use with `EncryptionProviderFactory.create({ algorithm: EEncryptionAlgorithm.* })` for strict type safety.
 */
export enum EEncryptionAlgorithm {
	// Symmetric AES-GCM
	AES_GCM = 'AES-GCM',
	AES_GCM_128 = 'AES-GCM-128',
	AES_GCM_256 = 'AES-GCM-256',

	// Symmetric Authenticated AES-CBC + HMAC-SHA-256
	AES_CBC = 'AES-CBC',
	AES_CBC_128 = 'AES-CBC-128',
	AES_CBC_256 = 'AES-CBC-256',
	AES_CBC_128_HMAC_SHA256 = 'AES-CBC-128+HMAC-SHA256',
	AES_CBC_256_HMAC_SHA256 = 'AES-CBC-256+HMAC-SHA256',
	AES_CBC_128_HMAC_SHA_256 = 'AES-CBC-128+HMAC-SHA-256',
	AES_CBC_256_HMAC_SHA_256 = 'AES-CBC-256+HMAC-SHA-256',

	// Asymmetric / Hybrid RSA-OAEP + AES-GCM
	RSA_OAEP = 'RSA-OAEP',
	RSA_OAEP_2048 = 'RSA-OAEP-2048',
	RSA_OAEP_4096 = 'RSA-OAEP-4096',
	RSA_OAEP_AES_GCM = 'RSA-OAEP+AES-GCM',
	RSA_OAEP_2048_AES_GCM_256 = 'RSA-OAEP-2048+AES-GCM-256',
	RSA_OAEP_4096_AES_GCM_256 = 'RSA-OAEP-4096+AES-GCM-256',

	// Asymmetric / Hybrid ECDH + HKDF + AES-GCM
	ECDH = 'ECDH',
	ECDH_P256 = 'ECDH-P-256',
	ECDH_P384 = 'ECDH-P-384',
	ECDH_P521 = 'ECDH-P-521',
	ECDH_AES_GCM = 'ECDH+AES-GCM',
	ECDH_P256_AES_GCM_256 = 'ECDH-P-256+AES-GCM-256',
	ECDH_P384_AES_GCM_256 = 'ECDH-P-384+AES-GCM-256',
	ECDH_P521_AES_GCM_256 = 'ECDH-P-521+AES-GCM-256',

	// Node.js synchronous AES-GCM
	NODE_CRYPTO = 'NODE-CRYPTO',

	// Streaming chunk cipher
	AES_CTR = 'AES-CTR',
	AES_256_CTR = 'AES-256-CTR'
}

/**
 * Symmetric AES-GCM algorithm identifiers.
 */
export type TAesGcmAlgorithm =
	| EEncryptionAlgorithm.AES_GCM
	| EEncryptionAlgorithm.AES_GCM_128
	| EEncryptionAlgorithm.AES_GCM_256
	| 'AES-GCM'
	| 'AES-GCM-128'
	| 'AES-GCM-256'
	| 'AES-256-GCM'
	| 'AES'
	| 'AES-256'

/**
 * Symmetric AES-CBC (Encrypt-then-MAC) algorithm identifiers.
 */
export type TAesCbcAlgorithm =
	| EEncryptionAlgorithm.AES_CBC
	| EEncryptionAlgorithm.AES_CBC_128
	| EEncryptionAlgorithm.AES_CBC_256
	| EEncryptionAlgorithm.AES_CBC_128_HMAC_SHA256
	| EEncryptionAlgorithm.AES_CBC_256_HMAC_SHA256
	| EEncryptionAlgorithm.AES_CBC_128_HMAC_SHA_256
	| EEncryptionAlgorithm.AES_CBC_256_HMAC_SHA_256
	| 'AES-CBC'
	| 'AES-CBC-128'
	| 'AES-CBC-256'
	| 'AES-CBC-128+HMAC-SHA256'
	| 'AES-CBC-256+HMAC-SHA256'
	| 'AES-CBC-128+HMAC-SHA-256'
	| 'AES-CBC-256+HMAC-SHA-256'

/**
 * Symmetric authenticated and block cipher algorithms.
 */
export type TSymmetricAlgorithm = TAesGcmAlgorithm | TAesCbcAlgorithm

/**
 * Node.js synchronous AES-GCM algorithm identifiers.
 */
export type TNodeCryptoAlgorithm =
	| EEncryptionAlgorithm.NODE_CRYPTO
	| 'NODE-CRYPTO'
	| 'NODE'

/**
 * Asymmetric RSA-OAEP direct and hybrid algorithms.
 */
export type TRSAAlgorithm =
	| EEncryptionAlgorithm.RSA_OAEP
	| EEncryptionAlgorithm.RSA_OAEP_2048
	| EEncryptionAlgorithm.RSA_OAEP_4096
	| EEncryptionAlgorithm.RSA_OAEP_AES_GCM
	| EEncryptionAlgorithm.RSA_OAEP_2048_AES_GCM_256
	| EEncryptionAlgorithm.RSA_OAEP_4096_AES_GCM_256
	| 'RSA-OAEP'
	| 'RSA-OAEP-2048'
	| 'RSA-OAEP-4096'
	| 'RSA-OAEP+AES-GCM'
	| 'RSA-OAEP-2048+AES-GCM-256'
	| 'RSA-OAEP-4096+AES-GCM-256'

/**
 * Asymmetric Elliptic-Curve Diffie-Hellman (ECDH) direct and hybrid algorithms.
 */
export type TECDHAlgorithm =
	| EEncryptionAlgorithm.ECDH
	| EEncryptionAlgorithm.ECDH_P256
	| EEncryptionAlgorithm.ECDH_P384
	| EEncryptionAlgorithm.ECDH_P521
	| EEncryptionAlgorithm.ECDH_AES_GCM
	| EEncryptionAlgorithm.ECDH_P256_AES_GCM_256
	| EEncryptionAlgorithm.ECDH_P384_AES_GCM_256
	| EEncryptionAlgorithm.ECDH_P521_AES_GCM_256
	| 'ECDH'
	| 'ECDH-P-256'
	| 'ECDH-P-384'
	| 'ECDH-P-521'
	| 'ECDH+AES-GCM'
	| 'ECDH-P-256+AES-GCM-256'
	| 'ECDH-P-384+AES-GCM-256'
	| 'ECDH-P-521+AES-GCM-256'

/**
 * Streaming chunk cipher algorithms.
 */
export type TStreamAlgorithm =
	| EEncryptionAlgorithm.AES_CTR
	| EEncryptionAlgorithm.AES_256_CTR
	| 'AES-CTR'
	| 'AES-256-CTR'

/**
 * Strict closed union of all algorithms accepted by `EncryptionProviderFactory` / `IProviderEncryptionOptions.algorithm`.
 * Invalid or misspelled algorithm strings fail at compile time.
 */
export type TProviderEncryptionAlgorithm =
	| TSymmetricAlgorithm
	| TRSAAlgorithm
	| TECDHAlgorithm
	| TNodeCryptoAlgorithm

/**
 * Union of all built-in supported cryptographic algorithms across Katlux providers.
 */
export type TSupportedAlgorithm =
	| TProviderEncryptionAlgorithm
	| TStreamAlgorithm

/**
 * Wire-level envelope algorithm union: provides full IDE autocompletion for all built-in Katlux algorithms
 * while allowing custom user-defined ciphers/algorithms in persisted `IEncryptedPayload.alg` envelopes.
 */
export type TEncryptionAlgorithm = TSupportedAlgorithm | (string & {})
