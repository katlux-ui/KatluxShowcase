import type {
	IEncryptionProvider,
	IEncryptedPayload,
	IEncryptionContext,
	TKeyProvider
} from './types'

function getSubtleCrypto(): SubtleCrypto {
	if (typeof globalThis !== 'undefined' && globalThis.crypto?.subtle) {
		return globalThis.crypto.subtle
	}
	try {
		const req = typeof require !== 'undefined' ? require : (globalThis as any).__non_webpack_require__
		if (req) {
			const nodeCrypto = req('node:crypto')
			if (nodeCrypto?.webcrypto?.subtle) {
				return nodeCrypto.webcrypto.subtle
			}
		}
	} catch {}
	throw new Error('[CWebCryptoEncryptionProvider] Web Crypto API (crypto.subtle) is not available.')
}

function getRandomValues(array: Uint8Array): Uint8Array {
	if (typeof globalThis !== 'undefined' && globalThis.crypto?.getRandomValues) {
		return globalThis.crypto.getRandomValues(array)
	}
	try {
		const req = typeof require !== 'undefined' ? require : (globalThis as any).__non_webpack_require__
		if (req) {
			const nodeCrypto = req('node:crypto')
			if (nodeCrypto?.randomFillSync) {
				return nodeCrypto.randomFillSync(array)
			}
		}
	} catch {}
	throw new Error('[CWebCryptoEncryptionProvider] crypto.getRandomValues is not available.')
}

function bufferToBase64(buffer: ArrayBuffer | Uint8Array): string {
	const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer)
	if (typeof Buffer !== 'undefined') {
		return Buffer.from(bytes).toString('base64')
	}
	let binary = ''
	for (let i = 0; i < bytes.byteLength; i++) {
		binary += String.fromCharCode(bytes[i])
	}
	return btoa(binary)
}

function base64ToBuffer(base64: string): Uint8Array {
	if (typeof Buffer !== 'undefined') {
		const buf = Buffer.from(base64, 'base64')
		return new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength)
	}
	const binary = atob(base64)
	const bytes = new Uint8Array(binary.length)
	for (let i = 0; i < binary.length; i++) {
		bytes[i] = binary.charCodeAt(i)
	}
	return bytes
}

export class CWebCryptoEncryptionProvider implements IEncryptionProvider {
	private defaultKey?: TKeyProvider

	constructor(key?: TKeyProvider) {
		if (key) this.defaultKey = key
	}

	setDefaultKey(key: TKeyProvider) {
		this.defaultKey = key
	}

	private async resolveCryptoKey(keyProvider?: TKeyProvider): Promise<CryptoKey> {
		const target = keyProvider || this.defaultKey
		if (!target) {
			throw new Error('[CWebCryptoEncryptionProvider] No encryption key or keyProvider was supplied.')
		}

		let rawKey: string | CryptoKey
		if (typeof target === 'function') {
			rawKey = await target()
		} else {
			rawKey = target
		}

		if (!rawKey) {
			throw new Error('[CWebCryptoEncryptionProvider] Key provider resolved to empty or undefined key.')
		}

		if (typeof rawKey !== 'string' && (rawKey as CryptoKey).algorithm) {
			return rawKey as CryptoKey
		}

		const subtle = getSubtleCrypto()
		const enc = new TextEncoder()
		// Derive 256-bit AES-GCM key from passphrase / secret string via SHA-256
		const keyHash = await subtle.digest('SHA-256', enc.encode(rawKey as string))
		return await subtle.importKey(
			'raw',
			keyHash,
			{ name: 'AES-GCM' },
			false,
			['encrypt', 'decrypt']
		)
	}

	static isEncrypted(payload: any): boolean {
		if (!payload || typeof payload !== 'object') return false
		return payload.__encrypted === true || (typeof payload.ciphertext === 'string' && typeof payload.iv === 'string')
	}

	async encrypt(data: any, options?: IEncryptionContext): Promise<IEncryptedPayload | any> {
		if (data === undefined || data === null) return data
		if (CWebCryptoEncryptionProvider.isEncrypted(data)) return data

		const cryptoKey = await this.resolveCryptoKey(options?.key)
		const subtle = getSubtleCrypto()
		const enc = new TextEncoder()

		// Optional field-level encryption
		if (options?.fields && options.fields.length > 0) {
			return this.encryptFields(data, options.fields, cryptoKey)
		}

		// Full payload encryption
		const jsonString = JSON.stringify(data)
		const iv = getRandomValues(new Uint8Array(12))

		const ciphertextBuffer = await subtle.encrypt(
			{ name: 'AES-GCM', iv: iv as BufferSource },
			cryptoKey,
			enc.encode(jsonString)
		)

		const envelope: IEncryptedPayload = {
			__encrypted: true,
			ciphertext: bufferToBase64(ciphertextBuffer),
			iv: bufferToBase64(iv),
			alg: 'AES-GCM'
		}

		return envelope
	}

	async decrypt(payload: any, options?: IEncryptionContext): Promise<any> {
		if (payload === undefined || payload === null) return payload

		// Field-level decryption
		if (options?.fields && options.fields.length > 0) {
			const cryptoKey = await this.resolveCryptoKey(options?.key)
			return this.decryptFields(payload, options.fields, cryptoKey)
		}

		// Full envelope decryption
		if (!CWebCryptoEncryptionProvider.isEncrypted(payload)) {
			return payload
		}

		const cryptoKey = await this.resolveCryptoKey(options?.key)
		const subtle = getSubtleCrypto()

		const iv = base64ToBuffer(payload.iv)
		const ciphertext = base64ToBuffer(payload.ciphertext)

		try {
			const decryptedBuffer = await subtle.decrypt(
				{ name: 'AES-GCM', iv: iv as BufferSource },
				cryptoKey,
				ciphertext as BufferSource
			)

			const jsonString = new TextDecoder().decode(decryptedBuffer)
			return JSON.parse(jsonString)
		} catch (err: any) {
			throw new Error(`[CWebCryptoEncryptionProvider] Decryption failed: ${err?.message || 'Authentication tag mismatch or corrupted ciphertext'}`)
		}
	}

	private async encryptFields(data: any, fields: string[], cryptoKey: CryptoKey): Promise<any> {
		if (Array.isArray(data)) {
			return Promise.all(data.map(item => this.encryptFields(item, fields, cryptoKey)))
		}
		if (data && typeof data === 'object') {
			const result = { ...data }
			const subtle = getSubtleCrypto()
			const enc = new TextEncoder()

			for (const field of fields) {
				if (field in result && result[field] !== undefined && result[field] !== null) {
					const valStr = JSON.stringify(result[field])
					const iv = getRandomValues(new Uint8Array(12))
					const ciphertextBuffer = await subtle.encrypt(
						{ name: 'AES-GCM', iv: iv as BufferSource },
						cryptoKey,
						enc.encode(valStr)
					)
					result[field] = {
						__encrypted: true,
						ciphertext: bufferToBase64(ciphertextBuffer),
						iv: bufferToBase64(iv),
						alg: 'AES-GCM'
					}
				}
			}
			return result
		}
		return data
	}

	private async decryptFields(data: any, fields: string[], cryptoKey: CryptoKey): Promise<any> {
		if (Array.isArray(data)) {
			return Promise.all(data.map(item => this.decryptFields(item, fields, cryptoKey)))
		}
		if (data && typeof data === 'object') {
			const result = { ...data }
			const subtle = getSubtleCrypto()

			for (const field of fields) {
				if (field in result && CWebCryptoEncryptionProvider.isEncrypted(result[field])) {
					const item = result[field]
					const iv = base64ToBuffer(item.iv)
					const ciphertext = base64ToBuffer(item.ciphertext)
					try {
						const decryptedBuffer = await subtle.decrypt(
							{ name: 'AES-GCM', iv: iv as BufferSource },
							cryptoKey,
							ciphertext as BufferSource
						)
						const jsonString = new TextDecoder().decode(decryptedBuffer)
						result[field] = JSON.parse(jsonString)
					} catch (err: any) {
						throw new Error(`[CWebCryptoEncryptionProvider] Field '${field}' decryption failed: ${err?.message || 'Invalid key or tampered ciphertext'}`)
					}
				}
			}
			return result
		}
		return data
	}
}
