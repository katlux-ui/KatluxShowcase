import type { TEncryptionAlgorithm, TKdfStrategy } from './algorithms'

export type TAadScheme =
	| 'canonical-field-v1'
	| 'request-context-v1'
	| 'explicit'

export interface IEncryptedPayload {
	__encrypted: true
	ciphertext: string
	alg: TEncryptionAlgorithm
	iv?: string
	salt?: string
	kdf?: TKdfStrategy | (string & {})
	iter?: number
	tag?: string
	wrappedKey?: string
	sharedKey?: boolean
	epk?: JsonWebKey
	/** Optional Key Identifier for role-based key routing and key rotation */
	kid?: string
	/** True if AEAD additionalData was bound during encryption */
	aad?: boolean
	/** Identifies the AAD construction scheme used when `aad` is true */
	aadScheme?: TAadScheme | (string & {})
	/** Optional Base64-encoded ECDSA sender signature over the canonical envelope */
	signature?: string
	/** Intended recipient identifier or public-key fingerprint bound into the sender signature */
	recipient?: string
	/** Epoch timestamp (ms) when the sender signature was created (freshness / replay protection) */
	signedAt?: number
	/** Optional epoch timestamp (ms) after which the sender signature is considered expired */
	signatureExpiresAt?: number
	/** Random Base64 freshness nonce bound into the sender signature */
	sigNonce?: string
}

export type TRawKey = string | CryptoKey | Uint8Array | ArrayBuffer
export type TKeyProvider = TRawKey | (() => TRawKey | Promise<TRawKey>)

export interface IDecryptErrorInfo {
	record: unknown
	field: string
	value: unknown
	error: Error
	index?: number
}

export const DECRYPT_ERROR_SENTINEL = Symbol.for('katlux.decrypt_error')
