import {
	CKeyManager,
	CWebCryptoEncryptionProvider,
	type IEncryptedPayload
} from './index'

/**
 * Generates an ephemeral 256-bit AES-GCM CryptoKey for re-encryption tests.
 */
export const createAesKey = async (): Promise<CryptoKey> => {
	const raw = CKeyManager.randomBytes(32)
	return await crypto.subtle.importKey(
		'raw',
		raw as BufferSource,
		{ name: 'AES-GCM' },
		false,
		['encrypt', 'decrypt']
	)
}

/**
 * Generates an ephemeral HMAC SHA-256 CryptoKey for blind-index re-encryption tests.
 */
export const createHmacKey = async (): Promise<CryptoKey> => {
	const raw = CKeyManager.randomBytes(32)
	return await crypto.subtle.importKey(
		'raw',
		raw as BufferSource,
		{ name: 'HMAC', hash: 'SHA-256' },
		false,
		['sign', 'verify']
	)
}

/**
 * Encrypts a single value into a standard Katlux envelope using WebCrypto.
 */
export const encryptValue = async (
	val: unknown,
	key: CryptoKey,
	kid: string,
	aad?: string
): Promise<IEncryptedPayload> => {
	const cipher = new CWebCryptoEncryptionProvider(key, {
		kid,
		kdf: 'none'
	})
	return await cipher.encrypt(val, { kid, aad })
}

