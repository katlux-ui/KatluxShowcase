import type { TEncryptionAlgorithm, TKdfStrategy } from './algorithms'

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
	/** Optional Base64-encoded ECDSA sender signature over the canonical envelope */
	signature?: string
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
