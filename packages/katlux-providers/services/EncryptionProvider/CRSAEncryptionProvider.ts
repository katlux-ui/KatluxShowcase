import type {
	IEncryptedPayload,
	IEncryptionContext,
	IKeyPair,
	TKeyProvider
} from './types'
import { AEncryptionProvider } from './AEncryptionProvider'
import { CKeyManager } from './CKeyManager'
import { getSubtleCrypto, textEncoder, textDecoder, safeSetProperty } from './cryptoUtils'

/**
 * Asymmetric / Hybrid encryption provider combining RSA-OAEP (2048/4096-bit) with AES-GCM-256.
 *
 * Direct RSA encryption is bounded by key size (RSA-4096 max ~446 bytes).
 * This provider implements the industry-standard Hybrid Encryption scheme:
 * 1. A random 256-bit AES-GCM data key is generated per encryption.
 * 2. Payload is encrypted with the AES-GCM data key (unlimited payload size, authenticated).
 * 3. The AES-GCM data key is wrapped with the recipient's RSA-OAEP public key.
 * 4. The envelope packages ciphertext, IV, and wrappedKey.
 * 5. Only the holder of the matching RSA private key can unwrap the data key and decrypt.
 *
 * Security Advisory (Sender Authenticity): Asymmetric hybrid encryption guarantees confidentiality
 * for the recipient, but does NOT authenticate the identity of the sender. Any party in possession
 * of the recipient's public key can encrypt data. In multi-user / multi-tenant workflows where sender
 * authenticity is required, sign payloads with a digital signature (e.g. ECDSA/RSA-PSS) or use
 * authenticated symmetric role keys (AES-GCM) governed by database role permissions.
 */
export class CRSAEncryptionProvider extends AEncryptionProvider {
	private publicKey?: CryptoKey
	private privateKey?: CryptoKey

	override setDefaultKey(key: TKeyProvider | IKeyPair | Record<string, any>): void {
		if (key === undefined || key === null) {
			this.clearKeys()
			return
		}
		if (typeof key === 'object') {
			const k = key as any
			if ('publicKey' in k || 'privateKey' in k || 'recipientPublicKey' in k || 'recipientPrivateKey' in k) {
				if (k.publicKey) this.setPublicKey(k.publicKey)
				if (k.recipientPublicKey) this.setPublicKey(k.recipientPublicKey)
				if (k.privateKey) this.setPrivateKey(k.privateKey)
				if (k.recipientPrivateKey) this.setPrivateKey(k.recipientPrivateKey)
				return
			}
			if (k.algorithm) {
				const cryptoKey = k as CryptoKey
				if (cryptoKey.type === 'public') {
					this.setPublicKey(cryptoKey)
					return
				}
				if (cryptoKey.type === 'private') {
					this.setPrivateKey(cryptoKey)
					return
				}
			}
		}
		throw new Error(
			'[CRSAEncryptionProvider] Use setPublicKey() and setPrivateKey() for asymmetric key management. ' +
			'setDefaultKey() is not applicable for string passphrases. Pass a public or private CryptoKey or key container ({ publicKey, privateKey }) instead.'
		)
	}

	constructor(
		publicKeyOrPair?: CryptoKey | IKeyPair | { publicKey?: CryptoKey; privateKey?: CryptoKey; recipientPublicKey?: CryptoKey; recipientPrivateKey?: CryptoKey; allowedKids?: string[]; allowedAlgorithms?: any[]; activeKid?: string; keys?: Record<string, any>; allowInsecureKdf?: boolean; maxAllowedIterations?: number; maxSaltDerivations?: number; hmacKey?: TKeyProvider },
		privateKey?: CryptoKey
	) {
		super(undefined, typeof publicKeyOrPair === 'object' && !('algorithm' in publicKeyOrPair) ? publicKeyOrPair as any : undefined)
		this.defaultAllowedAlgorithms = [
			'RSA-OAEP-4096+AES-GCM-256',
			'RSA-OAEP-2048+AES-GCM-256',
			'RSA-OAEP'
		]
		if (publicKeyOrPair && typeof publicKeyOrPair === 'object' && !('algorithm' in publicKeyOrPair)) {
			const k = publicKeyOrPair as any
			if (k.publicKey) this.setPublicKey(k.publicKey)
			if (k.recipientPublicKey) this.setPublicKey(k.recipientPublicKey)
			if (k.privateKey) this.setPrivateKey(k.privateKey)
			if (k.recipientPrivateKey) this.setPrivateKey(k.recipientPrivateKey)
		} else {
			if (publicKeyOrPair) this.setPublicKey(publicKeyOrPair as CryptoKey)
			if (privateKey) this.setPrivateKey(privateKey)
		}
	}

	setPublicKey(key: CryptoKey): void {
		if (key && (key.type !== 'public' || (key.algorithm && key.algorithm.name !== 'RSA-OAEP'))) {
			throw new Error(`[CRSAEncryptionProvider] Invalid public key: expected a 'public' RSA-OAEP CryptoKey, but received a '${key.type}' key with algorithm '${key.algorithm?.name}'.`)
		}
		this.publicKey = key
	}

	getPublicKey(): CryptoKey | undefined {
		return this.publicKey
	}

	setPrivateKey(key: CryptoKey): void {
		if (key && (key.type !== 'private' || (key.algorithm && key.algorithm.name !== 'RSA-OAEP'))) {
			throw new Error(`[CRSAEncryptionProvider] Invalid private key: expected a 'private' RSA-OAEP CryptoKey, but received a '${key.type}' key with algorithm '${key.algorithm?.name}'.`)
		}
		this.privateKey = key
	}

	getPrivateKey(): CryptoKey | undefined {
		return this.privateKey
	}

	override clearKeys(): void {
		super.clearKeys()
		this.publicKey = undefined
		this.privateKey = undefined
	}

	// ── Static Key Pair Utilities ────────────────────────────────────────────

	static async generateKeyPair(bits: 2048 | 4096 = 4096): Promise<IKeyPair> {
		return await CKeyManager.generateRSAKeyPair(bits, 'SHA-256', true)
	}

	static async exportPublicKey(key: CryptoKey): Promise<JsonWebKey> {
		return await CKeyManager.exportPublicKey(key)
	}

	static async exportPrivateKey(key: CryptoKey): Promise<JsonWebKey> {
		return await CKeyManager.exportPrivateKey(key)
	}

	static async importPublicKey(jwk: JsonWebKey): Promise<CryptoKey> {
		return await CKeyManager.importPublicKey(jwk, 'RSA-OAEP')
	}

	static async importPrivateKey(jwk: JsonWebKey, extractable: boolean = false): Promise<CryptoKey> {
		return await CKeyManager.importPrivateKey(jwk, 'RSA-OAEP', extractable)
	}

	static async importPublicKeyFromPEM(pem: string, hash: 'SHA-256' | 'SHA-512' = 'SHA-256'): Promise<CryptoKey> {
		return await CKeyManager.importPublicKeyFromPEM(pem, 'RSA-OAEP', 'P-256', hash)
	}

	static async importPrivateKeyFromPEM(pem: string, hash: 'SHA-256' | 'SHA-512' = 'SHA-256', extractable: boolean = false): Promise<CryptoKey> {
		return await CKeyManager.importPrivateKeyFromPEM(pem, 'RSA-OAEP', 'P-256', hash, extractable)
	}

	static async exportPublicKeyToPEM(key: CryptoKey): Promise<string> {
		return await CKeyManager.exportPublicKeyToPEM(key)
	}

	static async exportPrivateKeyToPEM(key: CryptoKey): Promise<string> {
		return await CKeyManager.exportPrivateKeyToPEM(key)
	}

	static override isEncrypted(payload: any): boolean {
		if (!payload || typeof payload !== 'object') return false
		return payload.__encrypted === true && typeof payload.ciphertext === 'string' && typeof payload.iv === 'string' && (typeof payload.wrappedKey === 'string' || payload.sharedKey === true)
	}

	override isEncrypted(payload: any): boolean {
		return CRSAEncryptionProvider.isEncrypted(payload)
	}

	// ── Value-Level Cryptographic Methods ────────────────────────────────────

	/**
	 * Encrypts a single value into a hybrid RSA-OAEP + AES-GCM envelope.
	 */
	async encryptValue(data: any, options?: IEncryptionContext): Promise<IEncryptedPayload> {
		const pubKey = (options?.publicKey as CryptoKey) || (options?.recipientPublicKey as CryptoKey) || this.publicKey
		if (!pubKey) {
			throw new Error('[CRSAEncryptionProvider] No RSA public key provided for encryption.')
		}

		const subtle = getSubtleCrypto()

		// 1. Generate ephemeral 256-bit AES-GCM data key
		const dataKey = await subtle.generateKey(
			{ name: 'AES-GCM', length: 256 },
			true,
			['encrypt', 'decrypt']
		)

		// 2. Encrypt plaintext payload with AES-GCM
		const jsonString = JSON.stringify(data)
		const iv = CKeyManager.randomBytes(12)
		const encryptParams: AesGcmParams = {
			name: 'AES-GCM',
			iv: iv as BufferSource
		}
		const aad = this._resolveEffectiveAad(options)
		let hasAad = false
		if (aad) {
			const aadBytes = typeof aad === 'string' ? textEncoder.encode(aad) : (aad instanceof Uint8Array ? aad : new Uint8Array(aad))
			if (aadBytes.byteLength > 0) {
				encryptParams.additionalData = aadBytes as BufferSource
				hasAad = true
			}
		}

		const ciphertextBuffer = await subtle.encrypt(
			encryptParams,
			dataKey,
			textEncoder.encode(jsonString)
		)

		// 3. Wrap AES-GCM data key with recipient's RSA-OAEP public key
		const rawKeyBuffer = await subtle.exportKey('raw', dataKey)
		let wrappedKeyBuffer: ArrayBuffer
		try {
			wrappedKeyBuffer = await subtle.encrypt(
				{ name: 'RSA-OAEP' },
				pubKey,
				rawKeyBuffer
			)
		} finally {
			new Uint8Array(rawKeyBuffer).fill(0)
		}

		const modulusLength = (pubKey.algorithm as RsaHashedKeyAlgorithm)?.modulusLength || 4096
		const kid = options?.kid || options?.keyId || this.activeKid
		return {
			__encrypted: true,
			ciphertext: CKeyManager.toBase64(ciphertextBuffer),
			iv: CKeyManager.toBase64(iv),
			wrappedKey: CKeyManager.toBase64(wrappedKeyBuffer),
			alg: `RSA-OAEP-${modulusLength}+AES-GCM-256`,
			...(kid ? { kid } : {}),
			...(hasAad ? { aad: true } : {})
		}
	}

	/**
	 * Decrypts a single hybrid RSA-OAEP + AES-GCM envelope back into its plaintext.
	 */
	async decryptValue(payload: IEncryptedPayload, options?: IEncryptionContext): Promise<any> {
		const metaErr = this._validateEnvelopeMetadata(payload, options)
		if (metaErr) throw metaErr

		const privKey = (options?.privateKey as CryptoKey) || (options?.recipientPrivateKey as CryptoKey) || this.privateKey
		if (!privKey) {
			throw new Error('[CRSAEncryptionProvider] No RSA private key provided for decryption.')
		}

		if (payload.alg && !payload.alg.startsWith('RSA-OAEP')) {
			throw new Error(`[CRSAEncryptionProvider] Unsupported or mismatched algorithm: expected 'RSA-OAEP', got '${payload.alg}'`)
		}

		if (!payload.wrappedKey) {
			throw new Error('[CRSAEncryptionProvider] Decryption rejected: missing wrappedKey in envelope')
		}
		if (!payload.iv) {
			throw new Error('[CRSAEncryptionProvider] Decryption rejected: missing IV in envelope')
		}

		const subtle = getSubtleCrypto()

		try {
			// 1. Unwrap AES-GCM data key using RSA-OAEP private key
			const wrappedKeyBytes = CKeyManager.fromBase64(payload.wrappedKey)
			const unwrappedRawKey = await subtle.decrypt(
				{ name: 'RSA-OAEP' },
				privKey,
				wrappedKeyBytes as BufferSource
			)

			let jsonString: string
			try {
				const dataKey = await subtle.importKey(
					'raw',
					unwrappedRawKey,
					{ name: 'AES-GCM' },
					false,
					['decrypt']
				)

				// 2. Decrypt ciphertext using unwrapped AES-GCM key
				const iv = CKeyManager.fromBase64(payload.iv!)
				let ciphertextBytes = CKeyManager.fromBase64(payload.ciphertext)
				if (payload.tag) {
					const tagBytes = CKeyManager.fromBase64(payload.tag)
					const combined = new Uint8Array(ciphertextBytes.length + tagBytes.length)
					combined.set(ciphertextBytes, 0)
					combined.set(tagBytes, ciphertextBytes.length)
					ciphertextBytes = combined
				}

				const decryptParams: AesGcmParams = {
					name: 'AES-GCM',
					iv: iv as BufferSource
				}
				const aad = this._resolveEffectiveAad(options, true)
				let hasAad = false

				const aadExpected = Boolean(
					aad ||
					options?.aad !== undefined ||
					options?.baseAad !== undefined ||
					options?.bindRequestContextAad === true ||
					(options?.aadFields && options.aadFields.length > 0)
				)

				if (options?.strict && aadExpected) {
					if (payload.aad === false) {
						throw new Error('[CRSAEncryptionProvider] ERR_STRICT_AAD_VIOLATION: Envelope explicitly specifies aad=false but AAD is required under strict mode.')
					}
					if (!aad) {
						throw new Error('[CRSAEncryptionProvider] ERR_STRICT_AAD_VIOLATION: Expected Authenticated Additional Data (AAD) is missing under strict mode.')
					}
				}

				if (payload.aad === true && !aad) {
					const prefix = options?.strict ? '[CRSAEncryptionProvider] ERR_STRICT_AAD_VIOLATION:' : '[CRSAEncryptionProvider]'
					throw new Error(`${prefix} Payload requires Authenticated Additional Data (AAD) for decryption, but none was provided.`)
				}

				const shouldApplyAad = payload.aad === true || (payload.aad !== false && (options?.strict || options?.bindRequestContextAad === true || options?.aad !== undefined || Boolean(aad)))
				if (shouldApplyAad && aad) {
					const aadBytes = typeof aad === 'string' ? textEncoder.encode(aad) : (aad instanceof Uint8Array ? aad : new Uint8Array(aad))
					if (aadBytes.byteLength > 0) {
						decryptParams.additionalData = aadBytes as BufferSource
						hasAad = true
					}
				}

				let decryptedBuffer: ArrayBuffer
				try {
					decryptedBuffer = await subtle.decrypt(
						decryptParams,
						dataKey,
						ciphertextBytes as BufferSource
					)
				} catch (firstErr: any) {
					if (!payload.aad && hasAad && !options?.strict) {
						try {
							decryptedBuffer = await subtle.decrypt(
								{ name: 'AES-GCM', iv: iv as BufferSource },
								dataKey,
								ciphertextBytes as BufferSource
							)
						} catch {
							throw firstErr
						}
					} else {
						throw firstErr
					}
				}

				try {
					jsonString = textDecoder.decode(decryptedBuffer)
				} finally {
					new Uint8Array(decryptedBuffer).fill(0)
				}
			} finally {
				new Uint8Array(unwrappedRawKey).fill(0)
			}
			return JSON.parse(jsonString)
		} catch (err: any) {
			if (err instanceof SyntaxError) throw err
			if (err.message && err.message.startsWith('[CRSAEncryptionProvider]')) throw err
			throw new Error(`[CRSAEncryptionProvider] Decryption failed: ${err?.message || 'Invalid private key or corrupted ciphertext'}`)
		}
	}

	override async encrypt(data: any, options?: IEncryptionContext): Promise<any> {
		if (data === undefined || data === null) return data
		if (this.isEncrypted(data)) return data

		if (options?.fields && options.fields.length > 0 && typeof data === 'object' && !Array.isArray(data)) {
			const pubKey = (options?.publicKey as CryptoKey) || (options?.recipientPublicKey as CryptoKey) || this.publicKey
			if (!pubKey) {
				throw new Error('[CRSAEncryptionProvider] No RSA public key provided for encryption.')
			}

			const fieldsToEncrypt = options.fields.filter(
				field => Object.prototype.hasOwnProperty.call(data, field) &&
					data[field] !== undefined &&
					data[field] !== null &&
					!this.isEncrypted(data[field])
			)

			if (fieldsToEncrypt.length === 0) {
				return { ...data }
			}

			const subtle = getSubtleCrypto()
			// 1. Generate one ephemeral AES-GCM data key and wrap it once
			const dataKey = await subtle.generateKey(
				{ name: 'AES-GCM', length: 256 },
				true,
				['encrypt', 'decrypt']
			)
			const rawKeyBuffer = await subtle.exportKey('raw', dataKey)
			let wrappedKeyBuffer: ArrayBuffer
			try {
				wrappedKeyBuffer = await subtle.encrypt(
					{ name: 'RSA-OAEP' },
					pubKey,
					rawKeyBuffer
				)
			} finally {
				new Uint8Array(rawKeyBuffer).fill(0)
			}

			const wrappedKeyBase64 = CKeyManager.toBase64(wrappedKeyBuffer)
			const modulusLength = (pubKey.algorithm as RsaHashedKeyAlgorithm)?.modulusLength || 4096
			const alg = `RSA-OAEP-${modulusLength}+AES-GCM-256`

			const result: Record<string, any> = { ...data }

			for (const field of fieldsToEncrypt) {
				const val = result[field]
				const jsonString = JSON.stringify(val)
				const iv = CKeyManager.randomBytes(12)
				const fieldOptions = this._bindFieldAad(data, field, options)
				const aad = this._resolveEffectiveAad(fieldOptions)
				let hasAad = false
				const encryptParams: AesGcmParams = {
					name: 'AES-GCM',
					iv: iv as BufferSource
				}
				if (aad) {
					const aadBytes = typeof aad === 'string' ? textEncoder.encode(aad) : (aad instanceof Uint8Array ? aad : new Uint8Array(aad))
					if (aadBytes.byteLength > 0) {
						encryptParams.additionalData = aadBytes as BufferSource
						hasAad = true
					}
				}
				const ciphertextBuffer = await subtle.encrypt(
					encryptParams,
					dataKey,
					textEncoder.encode(jsonString)
				)
				const kid = options?.kid || options?.keyId || this.activeKid
				const fieldPayload: Record<string, any> = {
					__encrypted: true,
					ciphertext: CKeyManager.toBase64(ciphertextBuffer),
					iv: CKeyManager.toBase64(iv),
					wrappedKey: wrappedKeyBase64,
					sharedKey: true,
					alg,
					...(kid ? { kid } : {}),
					...(hasAad ? { aad: true } : {})
				}
				safeSetProperty(result, field, fieldPayload)
			}

			return result
		}

		return super.encrypt(data, options)
	}

	override async decrypt(payload: any, options?: IEncryptionContext): Promise<any> {
		if (payload === undefined || payload === null) return payload
		if (this.isEncrypted(payload)) {
			return this.decryptValue(payload, options)
		}

		if (Array.isArray(payload)) {
			const batchKeyCache = (options as any)?._batchKeyCache || new Map<string, CryptoKey>()
			const childOptions = { ...options, _batchKeyCache: batchKeyCache }
			return Promise.all(payload.map(item => this.decrypt(item, childOptions)))
		}

		if (typeof payload === 'object' && !(payload instanceof Uint8Array) && !(payload instanceof ArrayBuffer)) {
			if (options?.strict && Object.keys(payload).length === 0) {
				const err = new Error('[CRSAEncryptionProvider] Strict decryption violation: empty object payload is not encrypted under strict mode.')
				return this._handleDecryptError(err, payload, '', payload, undefined, options)
			}
			const privKey = (options?.privateKey as CryptoKey) || (options?.recipientPrivateKey as CryptoKey) || this.privateKey
			if (!privKey) {
				return super.decrypt(payload, options)
			}

			const result: Record<string, any> = { ...payload }
			const targetKeys = (options?.fields && options.fields.length > 0)
				? options.fields.filter(f => Object.prototype.hasOwnProperty.call(result, f))
				: Object.keys(result)

			const strictViolationKeys = this._resolveStrictViolationKeys(result, targetKeys, options)
			for (const key of strictViolationKeys) {
				const err = new Error(`[AEncryptionProvider] Strict decryption violation: field '${key}' contains unencrypted plaintext.`)
				const fallbackVal = this._handleDecryptError(err, result, key, payload[key], undefined, options)
				safeSetProperty(result, key, fallbackVal)
			}

			const subtle = getSubtleCrypto()
			const unwrappedKeyCache: Map<string, CryptoKey> = (options as any)?._batchKeyCache || new Map<string, CryptoKey>()

			const getOrUnwrapKey = async (wrappedKeyB64: string): Promise<CryptoKey> => {
				let cached = unwrappedKeyCache.get(wrappedKeyB64)
				if (!cached) {
					const wrappedKeyBytes = CKeyManager.fromBase64(wrappedKeyB64)
					let unwrappedRawKey: ArrayBuffer
					try {
						unwrappedRawKey = await subtle.decrypt(
							{ name: 'RSA-OAEP' },
							privKey,
							wrappedKeyBytes as BufferSource
						)
					} catch (err: any) {
						throw new Error(`[CRSAEncryptionProvider] Decryption failed: ${err?.message || 'Invalid private key or corrupted ciphertext'}`)
					}
					try {
						cached = await subtle.importKey(
							'raw',
							unwrappedRawKey,
							{ name: 'AES-GCM' },
							false,
							['decrypt']
						)
						unwrappedKeyCache.set(wrappedKeyB64, cached)
					} finally {
						new Uint8Array(unwrappedRawKey).fill(0)
					}
				}
				return cached
			}

			let mutated = false
			const activeTopWrappedKey = payload.wrappedKey

			for (const key of targetKeys) {
				if (this.isEncrypted(result[key])) {
					const fieldPayload = result[key]
					const fieldOptions = this._bindFieldAad(result, key, options)
					const metaErr = this._validateEnvelopeMetadata(fieldPayload, fieldOptions)
					if (metaErr) throw metaErr

					const wrappedKeyToUse = fieldPayload.wrappedKey || activeTopWrappedKey
					if (!wrappedKeyToUse) {
						throw new Error(`[CRSAEncryptionProvider] No wrappedKey found for encrypted field '${key}'.`)
					}
					const dataKey = await getOrUnwrapKey(wrappedKeyToUse)
					const iv = CKeyManager.fromBase64(fieldPayload.iv!)
					let ciphertextBytes = CKeyManager.fromBase64(fieldPayload.ciphertext)
					if (fieldPayload.tag) {
						const tagBytes = CKeyManager.fromBase64(fieldPayload.tag)
						const combined = new Uint8Array(ciphertextBytes.length + tagBytes.length)
						combined.set(ciphertextBytes, 0)
						combined.set(tagBytes, ciphertextBytes.length)
						ciphertextBytes = combined
					}

					const decryptParams: AesGcmParams = {
						name: 'AES-GCM',
						iv: iv as BufferSource
					}
					const aad = this._resolveEffectiveAad(fieldOptions, true)
					let hasAad = false

					const aadExpected = Boolean(
						aad ||
						fieldOptions?.aad !== undefined ||
						fieldOptions?.baseAad !== undefined ||
						fieldOptions?.bindRequestContextAad === true ||
						(fieldOptions?.aadFields && fieldOptions.aadFields.length > 0)
					)

					if (fieldOptions?.strict && aadExpected) {
						if (fieldPayload.aad === false) {
							throw new Error('[CRSAEncryptionProvider] ERR_STRICT_AAD_VIOLATION: Envelope explicitly specifies aad=false but AAD is required under strict mode.')
						}
						if (!aad) {
							throw new Error('[CRSAEncryptionProvider] ERR_STRICT_AAD_VIOLATION: Expected Authenticated Additional Data (AAD) is missing under strict mode.')
						}
					}

					if (fieldPayload.aad === true && !aad) {
						const prefix = fieldOptions?.strict ? '[CRSAEncryptionProvider] ERR_STRICT_AAD_VIOLATION:' : '[CRSAEncryptionProvider]'
						throw new Error(`${prefix} Payload requires Authenticated Additional Data (AAD) for decryption, but none was provided.`)
					}

					const shouldApplyAad = fieldPayload.aad === true || (fieldPayload.aad !== false && (fieldOptions?.strict || fieldOptions?.bindRequestContextAad === true || fieldOptions?.aad !== undefined || Boolean(aad)))
					if (shouldApplyAad && aad) {
						const aadBytes = typeof aad === 'string' ? textEncoder.encode(aad) : (aad instanceof Uint8Array ? aad : new Uint8Array(aad))
						if (aadBytes.byteLength > 0) {
							decryptParams.additionalData = aadBytes as BufferSource
							hasAad = true
						}
					}

					let decryptedBuffer: ArrayBuffer
					try {
						decryptedBuffer = await subtle.decrypt(
							decryptParams,
							dataKey,
							ciphertextBytes as BufferSource
						)
					} catch (firstErr: any) {
						if (!fieldPayload.aad && hasAad && !fieldOptions?.strict) {
							try {
								decryptedBuffer = await subtle.decrypt(
									{ name: 'AES-GCM', iv: iv as BufferSource },
									dataKey,
									ciphertextBytes as BufferSource
								)
							} catch {
								throw firstErr
							}
						} else {
							throw firstErr
						}
					}

					let jsonString: string
					try {
						jsonString = textDecoder.decode(decryptedBuffer)
					} finally {
						new Uint8Array(decryptedBuffer).fill(0)
					}
					safeSetProperty(result, key, JSON.parse(jsonString))
					mutated = true
				}
			}

			const firstSharedField = Object.values(payload).find(
				f => f && typeof f === 'object' && (f as any).sharedKey === true && (f as any).wrappedKey
			) as any
			if (payload.wrappedKey && !firstSharedField?.preserveDomainWrappedKey && firstSharedField?.wrappedKey === payload.wrappedKey) {
				delete result.wrappedKey
			}

			return mutated ? result : payload
		}

		return super.decrypt(payload, options)
	}
}
