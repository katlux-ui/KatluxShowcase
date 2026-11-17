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
 * Symmetric authenticated and block cipher algorithms.
 */
export type TSymmetricAlgorithm =
	| 'AES-GCM'
	| 'AES-GCM-128'
	| 'AES-GCM-256'
	| 'AES-CBC'
	| 'AES-CBC-128'
	| 'AES-CBC-256'
	| 'AES-CBC-128+HMAC-SHA256'
	| 'AES-CBC-256+HMAC-SHA256'
	| 'AES-CBC-128+HMAC-SHA-256'
	| 'AES-CBC-256+HMAC-SHA-256'

/**
 * Asymmetric RSA-OAEP direct and hybrid algorithms.
 */
export type TRSAAlgorithm =
	| 'RSA-OAEP'
	| 'RSA-OAEP-2048'
	| 'RSA-OAEP-4096'
	| 'RSA-OAEP-2048+AES-GCM-256'
	| 'RSA-OAEP-4096+AES-GCM-256'

/**
 * Asymmetric Elliptic-Curve Diffie-Hellman (ECDH) direct and hybrid algorithms.
 */
export type TECDHAlgorithm =
	| 'ECDH'
	| 'ECDH-P-256'
	| 'ECDH-P-384'
	| 'ECDH-P-521'
	| 'ECDH-P-256+AES-GCM-256'
	| 'ECDH-P-384+AES-GCM-256'
	| 'ECDH-P-521+AES-GCM-256'

/**
 * Streaming chunk cipher algorithms.
 */
export type TStreamAlgorithm = 'AES-CTR' | 'AES-256-CTR'

/**
 * Union of all built-in supported cryptographic algorithms across Katlux providers.
 */
export type TSupportedAlgorithm =
	| TSymmetricAlgorithm
	| TRSAAlgorithm
	| TECDHAlgorithm
	| TStreamAlgorithm

/**
 * Open union: provides full IDE autocompletion for all built-in Katlux algorithms
 * while allowing custom user-defined ciphers/algorithms.
 */
export type TEncryptionAlgorithm = TSupportedAlgorithm | (string & {})
