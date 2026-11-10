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
