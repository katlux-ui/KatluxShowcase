import type {
	IEncryptedPayload,
	IEncryptionContext,
	IKeyPair,
	TKeyProvider
} from './types'
import { AEncryptionProvider } from './AEncryptionProvider'
import { CKeyManager } from './CKeyManager'
import { getSubtleCrypto, textEncoder, textDecoder, safeSetProperty, getSafeKeyIdentifier } from './cryptoUtils'
import {
	clonePreservingProto,
	resolveDecryptionAadOrThrow,
	verifyPinnedRecipientKey,
	signAsymmetricEnvelope,
	verifyAsymmetricEnvelopeSignature,
	type IAsymmetricSecurityDefaults
} from './encryptionHelpers'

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
	private _configuredKid?: string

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
		publicKeyOrPair?: CryptoKey | IKeyPair | ({ publicKey?: CryptoKey; privateKey?: CryptoKey; recipientPublicKey?: CryptoKey; recipientPrivateKey?: CryptoKey; kid?: string; keyId?: string; allowedKids?: string[]; allowedAlgorithms?: any[]; activeKid?: string; keys?: Record<string, any>; allowInsecureKdf?: boolean; allowUnboundAadFallback?: boolean; maxAllowedIterations?: number; maxSaltDerivations?: number; hmacKey?: TKeyProvider } & IAsymmetricSecurityDefaults),
		privateKey?: CryptoKey
	) {
		const isOptsObj = Boolean(publicKeyOrPair && typeof publicKeyOrPair === 'object' && !('algorithm' in publicKeyOrPair))
		super(undefined, isOptsObj ? (publicKeyOrPair as any) : undefined)
		this.defaultAllowedAlgorithms = [
			'RSA-OAEP-4096+AES-GCM-256',
			'RSA-OAEP-2048+AES-GCM-256',
			'RSA-OAEP'
		]
		if (isOptsObj) {
			const k = publicKeyOrPair as any
			if (k.kid || k.keyId) this._configuredKid = k.kid || k.keyId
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

	static async generateKeyPair(bits: 2048 | 4096 = 4096, extractable: boolean = false): Promise<IKeyPair> {
		return await CKeyManager.generateRSAKeyPair(bits, 'SHA-256', extractable)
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

	private async _resolvePublicKeyAndKid(options?: IEncryptionContext): Promise<{ publicKey: CryptoKey; kid?: string }> {
		const effectiveKeys = options?.keys || this.keys
		const explicitPub = (options?.publicKey as CryptoKey) || (options?.recipientPublicKey as CryptoKey)
		const explicitKid = options?.kid || options?.keyId || options?.activeKid
		const targetKid = explicitKid || this.activeKid || this._configuredKid

		const finalize = async (publicKey: CryptoKey, kid?: string): Promise<{ publicKey: CryptoKey; kid?: string }> => {
			await verifyPinnedRecipientKey(publicKey, kid, options, this._getAsymmetricSecurityDefaults())
			return { publicKey, kid }
		}

		if (explicitPub) {
			return finalize(explicitPub, targetKid)
		}

		let candidate: any = options?.key
		let resolvedKid: string | undefined = targetKid

		if (!candidate && effectiveKeys) {
			if (targetKid) {
				if (effectiveKeys[targetKid]) {
					candidate = effectiveKeys[targetKid]
					resolvedKid = targetKid
				} else if (options?.activeKid || this.activeKid) {
					throw new Error(`[CRSAEncryptionProvider] Active kid '${targetKid}' not found in keyring keys.`)
				}
			} else {
				const kids = Object.keys(effectiveKeys)
				if (kids.length > 0) {
					resolvedKid = kids[0]
					candidate = effectiveKeys[kids[0]]
				}
			}
		}

		if (candidate) {
			const resolved = typeof candidate === 'function' ? await candidate() : candidate
			const pub = resolved?.publicKey || resolved?.recipientPublicKey || (resolved?.type === 'public' ? resolved : undefined)
			if (pub) {
				if (pub.type !== 'public' || (pub.algorithm && pub.algorithm.name !== 'RSA-OAEP')) {
					throw new Error(`[CRSAEncryptionProvider] Invalid public key: expected a 'public' RSA-OAEP CryptoKey.`)
				}
				return finalize(pub, resolvedKid)
			}
		}

		if (this.publicKey) {
			return finalize(this.publicKey, resolvedKid)
		}

		throw new Error('[CRSAEncryptionProvider] No RSA public key provided for encryption.')
	}

	private async _resolvePrivateKeyForDecrypt(payload: IEncryptedPayload, options?: IEncryptionContext): Promise<CryptoKey> {
		const effectiveKeys = options?.keys || this.keys
		const effectiveActiveKid = options?.activeKid || this.activeKid || this._configuredKid

		let candidate: any
		if (payload?.kid && options?.keys?.[payload.kid]) {
			candidate = options.keys[payload.kid]
		} else if (options?.privateKey || options?.recipientPrivateKey) {
			candidate = options.privateKey || options.recipientPrivateKey
		} else if (payload?.kid && this.keys?.[payload.kid]) {
			candidate = this.keys[payload.kid]
		} else if (options?.key) {
			candidate = options.key
		} else if (effectiveKeys && effectiveActiveKid && effectiveKeys[effectiveActiveKid]) {
			candidate = effectiveKeys[effectiveActiveKid]
		} else if (this.privateKey) {
			candidate = this.privateKey
		} else if (effectiveKeys && !payload?.kid) {
			const kids = Object.keys(effectiveKeys)
			if (kids.length > 0) candidate = effectiveKeys[kids[0]]
		}

		if (candidate) {
			const resolved = typeof candidate === 'function' ? await candidate() : candidate
			const priv = resolved?.privateKey || resolved?.recipientPrivateKey || (resolved?.type === 'private' ? resolved : undefined)
			if (priv) {
				if (priv.type !== 'private' || (priv.algorithm && priv.algorithm.name !== 'RSA-OAEP')) {
					throw new Error(`[CRSAEncryptionProvider] Invalid private key: expected a 'private' RSA-OAEP CryptoKey.`)
				}
				return priv
			}
		}

		throw new Error('[CRSAEncryptionProvider] No RSA private key provided for decryption.')
	}

	private async _decryptGcmPayloadWithKey(dataKey: CryptoKey, payload: IEncryptedPayload, options?: IEncryptionContext): Promise<any> {
		const subtle = getSubtleCrypto()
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
		const { aadBytes, hasAad, canUseUnboundFallback } = resolveDecryptionAadOrThrow(
			'CRSAEncryptionProvider',
			payload,
			aad,
			options,
			this.allowUnboundAadFallback
		)
		if (aadBytes) {
			decryptParams.additionalData = aadBytes as BufferSource
		}

		let decryptedBuffer: ArrayBuffer
		try {
			decryptedBuffer = await subtle.decrypt(
				decryptParams,
				dataKey,
				ciphertextBytes as BufferSource
			)
		} catch (firstErr: any) {
			if (!payload.aad && hasAad && canUseUnboundFallback) {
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
		try {
			return JSON.parse(jsonString)
		} catch (err: any) {
			if (err instanceof SyntaxError) {
				throw new SyntaxError('[CRSAEncryptionProvider] Decryption failed: Malformed JSON payload.')
			}
			throw err
		}
	}

	// ── Value-Level Cryptographic Methods ────────────────────────────────────

	/**
	 * Encrypts a single value into a hybrid RSA-OAEP + AES-GCM envelope.
	 */
	async encryptValue(data: any, options?: IEncryptionContext): Promise<IEncryptedPayload> {
		const { publicKey: pubKey, kid } = await this._resolvePublicKeyAndKid(options)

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
		const envelope: IEncryptedPayload = {
			__encrypted: true,
			ciphertext: CKeyManager.toBase64(ciphertextBuffer),
			iv: CKeyManager.toBase64(iv),
			wrappedKey: CKeyManager.toBase64(wrappedKeyBuffer),
			alg: `RSA-OAEP-${modulusLength}+AES-GCM-256`,
			...(kid ? { kid } : {}),
			...(hasAad ? { aad: true } : {})
		}
		return signAsymmetricEnvelope(envelope, options, this._getAsymmetricSecurityDefaults())
	}

	/**
	 * Decrypts a single hybrid RSA-OAEP + AES-GCM envelope back into its plaintext.
	 */
	async decryptValue(payload: IEncryptedPayload, options?: IEncryptionContext): Promise<any> {
		const metaErr = this._validateEnvelopeMetadata(payload, options)
		if (metaErr) throw metaErr

		await verifyAsymmetricEnvelopeSignature('CRSAEncryptionProvider', payload, options, this._getAsymmetricSecurityDefaults())

		const privKey = await this._resolvePrivateKeyForDecrypt(payload, options)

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

			try {
				const dataKey = await subtle.importKey(
					'raw',
					unwrappedRawKey,
					{ name: 'AES-GCM' },
					false,
					['decrypt']
				)

				// 2. Decrypt ciphertext using unwrapped AES-GCM key
				return await this._decryptGcmPayloadWithKey(dataKey, payload, options)
			} finally {
				new Uint8Array(unwrappedRawKey).fill(0)
			}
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
			const { publicKey: pubKey, kid } = await this._resolvePublicKeyAndKid(options)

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
				const fieldPayload: IEncryptedPayload = {
					__encrypted: true,
					ciphertext: CKeyManager.toBase64(ciphertextBuffer),
					iv: CKeyManager.toBase64(iv),
					wrappedKey: wrappedKeyBase64,
					sharedKey: true,
					alg,
					...(kid ? { kid } : {}),
					...(hasAad ? { aad: true } : {})
				}
				const signedFieldPayload = await signAsymmetricEnvelope(fieldPayload, options, this._getAsymmetricSecurityDefaults())
				safeSetProperty(result, field, signedFieldPayload)
			}

			return result
		}

		return super.encrypt(data, options)
	}

	private async _decryptItem(payload: any, options?: IEncryptionContext, rowIndex?: number): Promise<any> {
		if (payload === undefined || payload === null) return payload
		if (this.isEncrypted(payload)) {
			const metaErr = this._validateEnvelopeMetadata(payload, options)
			if (metaErr) {
				return this._handleDecryptError(metaErr, payload, '', payload, rowIndex, options)
			}
			try {
				return await this.decryptValue(payload, options)
			} catch (err: any) {
				return this._handleDecryptError(err, payload, '', payload, rowIndex, options)
			}
		}

		if (Array.isArray(payload)) {
			const batchKeyCache = (options as any)?._batchKeyCache || new Map<string, CryptoKey>()
			const childOptions = { ...options, _batchKeyCache: batchKeyCache }
			return Promise.all(payload.map((item, idx) => this._decryptItem(item, childOptions, idx)))
		}

		if (typeof payload === 'object' && !(payload instanceof Uint8Array) && !(payload instanceof ArrayBuffer)) {
			if (options?.strict && Object.keys(payload).length === 0) {
				const err = new Error('[CRSAEncryptionProvider] Strict decryption violation: empty object payload is not encrypted under strict mode.')
				return this._handleDecryptError(err, payload, '', payload, rowIndex, options)
			}

			const result = clonePreservingProto(payload)
			const targetKeys = (options?.fields && options.fields.length > 0)
				? options.fields.filter(f => Object.prototype.hasOwnProperty.call(result, f))
				: Object.keys(result)

			let mutated = false
			const strictViolationKeys = this._resolveStrictViolationKeys(result, targetKeys, options)
			for (const key of strictViolationKeys) {
				const err = new Error(`[AEncryptionProvider] Strict decryption violation: field '${key}' contains unencrypted plaintext.`)
				const fallbackVal = this._handleDecryptError(err, result, key, payload[key], rowIndex, options)
				safeSetProperty(result, key, fallbackVal)
				mutated = true
			}

			const subtle = getSubtleCrypto()
			const unwrappedKeyCache: Map<string, CryptoKey> = (options as any)?._batchKeyCache || new Map<string, CryptoKey>()

			const getOrUnwrapKey = async (wrappedKeyB64: string, fieldPayload: IEncryptedPayload, fieldOptions?: IEncryptionContext): Promise<CryptoKey> => {
				const privKey = await this._resolvePrivateKeyForDecrypt(fieldPayload, fieldOptions)
				const cacheKey = `${fieldPayload.kid || ''}:${getSafeKeyIdentifier(privKey)}:${wrappedKeyB64}`
				let cached = unwrappedKeyCache.get(cacheKey)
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
						unwrappedKeyCache.set(cacheKey, cached)
					} finally {
						new Uint8Array(unwrappedRawKey).fill(0)
					}
				}
				return cached
			}

			const activeTopWrappedKey = payload.wrappedKey

			for (const key of targetKeys) {
				if (this.isEncrypted(result[key])) {
					const fieldPayload = result[key]
					const fieldOptions = this._bindFieldAad(payload, key, options)
					const metaErr = this._validateEnvelopeMetadata(fieldPayload, fieldOptions)
					if (metaErr) {
						safeSetProperty(result, key, this._handleDecryptError(metaErr, result, key, fieldPayload, rowIndex, fieldOptions))
						mutated = true
						continue
					}

					try {
						await verifyAsymmetricEnvelopeSignature('CRSAEncryptionProvider', fieldPayload, fieldOptions, this._getAsymmetricSecurityDefaults())
						if (fieldPayload.alg && !fieldPayload.alg.startsWith('RSA-OAEP')) {
							throw new Error(`[CRSAEncryptionProvider] Unsupported or mismatched algorithm: expected 'RSA-OAEP', got '${fieldPayload.alg}'`)
						}
						if (!fieldPayload.iv) {
							throw new Error('[CRSAEncryptionProvider] Decryption rejected: missing IV in envelope')
						}
						const wrappedKeyToUse = fieldPayload.wrappedKey || activeTopWrappedKey
						if (!wrappedKeyToUse) {
							throw new Error(`[CRSAEncryptionProvider] No wrappedKey found for encrypted field '${key}'.`)
						}
						const dataKey = await getOrUnwrapKey(wrappedKeyToUse, fieldPayload, fieldOptions)
						const decryptedVal = await this._decryptGcmPayloadWithKey(dataKey, fieldPayload, fieldOptions)
						safeSetProperty(result, key, decryptedVal)
						mutated = true
					} catch (err: any) {
						const wrappedErr = (err instanceof SyntaxError || (err?.message && err.message.startsWith('[CRSAEncryptionProvider]')))
							? err
							: new Error(`[CRSAEncryptionProvider] Decryption failed: ${err?.message || 'Invalid private key or corrupted ciphertext'}`)
						safeSetProperty(result, key, this._handleDecryptError(wrappedErr, result, key, fieldPayload, rowIndex, fieldOptions))
						mutated = true
					}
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

	override async decrypt(payload: any, options?: IEncryptionContext): Promise<any> {
		return this._decryptItem(payload, options, undefined)
	}
}
