import type {
	IEncryptedPayload,
	IEncryptionContext,
	IKeyPair,
	TKeyProvider
} from './types'
import { AEncryptionProvider } from './AEncryptionProvider'
import { CKeyManager } from './CKeyManager'
import { getSubtleCrypto, resolveInfoBytes, textEncoder, textDecoder, safeSetProperty } from './cryptoUtils'
import {
	clonePreservingProto,
	resolveDecryptionAadOrThrow,
	verifyPinnedRecipientKey,
	signAsymmetricEnvelope,
	verifyAsymmetricEnvelopeSignature,
	type IAsymmetricSecurityDefaults
} from './encryptionHelpers'

export type TECDHCurve = 'P-256' | 'P-384' | 'P-521'

const CURVE_BIT_LENGTH: Record<TECDHCurve, number> = {
	'P-256': 256,
	'P-384': 384,
	'P-521': 528
}

/**
 * Modern Asymmetric / Hybrid encryption provider using ECDH (Elliptic Curve Diffie-Hellman)
 * with HKDF key derivation and AES-GCM-256 authenticated encryption.
 *
 * Implements forward-secure hybrid encryption:
 * 1. An ephemeral ECDH keypair is generated per encryption operation.
 * 2. Key agreement with recipient's ECDH public key produces a high-entropy shared secret.
 * 3. HKDF derives a 256-bit AES-GCM data key from the shared secret.
 * 4. Payload is encrypted with AES-GCM.
 * 5. Ephemeral public key (JWK) is attached to the envelope (`epk`).
 * 6. Only the recipient with the matching private key can agree with `epk` and decrypt.
 *
 * Security Advisory (Sender Authenticity): ECDH ephemeral-static hybrid encryption guarantees confidentiality
 * for the recipient, but does NOT authenticate the identity of the sender. Any party with the recipient's
 * public key can generate an ephemeral keypair and send encrypted envelopes. In multi-user / multi-tenant
 * SaaS environments requiring sender authenticity, sign payloads with a digital signature (ECDSA/Ed25519)
 * or use authenticated symmetric role keys (AES-GCM) managed via database role permissions.
 */
export class CECDHEncryptionProvider extends AEncryptionProvider {
	private recipientPublicKey?: CryptoKey
	private recipientPrivateKey?: CryptoKey
	private curve: TECDHCurve
	private _configuredKid?: string

	override setDefaultKey(key: TKeyProvider | IKeyPair | Record<string, any>): void {
		if (key === undefined || key === null) {
			this.clearKeys()
			return
		}
		if (typeof key === 'object') {
			const k = key as any
			if ('publicKey' in k || 'privateKey' in k || 'recipientPublicKey' in k || 'recipientPrivateKey' in k) {
				if (k.recipientPublicKey) this.setRecipientPublicKey(k.recipientPublicKey)
				if (k.publicKey) this.setRecipientPublicKey(k.publicKey)
				if (k.recipientPrivateKey) this.setRecipientPrivateKey(k.recipientPrivateKey)
				if (k.privateKey) this.setRecipientPrivateKey(k.privateKey)
				return
			}
			if (k.algorithm) {
				const cryptoKey = k as CryptoKey
				if (cryptoKey.type === 'public') {
					this.setRecipientPublicKey(cryptoKey)
					return
				}
				if (cryptoKey.type === 'private') {
					this.setRecipientPrivateKey(cryptoKey)
					return
				}
			}
		}
		throw new Error(
			'[CECDHEncryptionProvider] Use setRecipientPublicKey() and setRecipientPrivateKey() for asymmetric key management. ' +
			'setDefaultKey() is not applicable for string passphrases. Pass a public or private CryptoKey or key container ({ recipientPublicKey, recipientPrivateKey }) instead.'
		)
	}

	constructor(
		recipientPublicKeyOrPair?: CryptoKey | IKeyPair | ({ recipientPublicKey?: CryptoKey; publicKey?: CryptoKey; recipientPrivateKey?: CryptoKey; privateKey?: CryptoKey; curve?: TECDHCurve; kid?: string; keyId?: string; allowedKids?: string[]; allowedAlgorithms?: any[]; activeKid?: string; keys?: Record<string, any>; allowInsecureKdf?: boolean; allowUnboundAadFallback?: boolean; maxAllowedIterations?: number; maxSaltDerivations?: number; hmacKey?: TKeyProvider } & IAsymmetricSecurityDefaults),
		recipientPrivateKey?: CryptoKey,
		curve: TECDHCurve = 'P-256'
	) {
		const isOptsObj = Boolean(recipientPublicKeyOrPair && typeof recipientPublicKeyOrPair === 'object' && !('algorithm' in recipientPublicKeyOrPair))
		super(undefined, isOptsObj ? (recipientPublicKeyOrPair as any) : undefined)
		this.defaultAllowedAlgorithms = [
			'ECDH-P-256+AES-GCM-256',
			'ECDH-P-384+AES-GCM-256',
			'ECDH-P-521+AES-GCM-256',
			'ECDH'
		]
		if (isOptsObj) {
			const k = recipientPublicKeyOrPair as any
			if (k.kid || k.keyId) this._configuredKid = k.kid || k.keyId
			if (k.recipientPublicKey) this.setRecipientPublicKey(k.recipientPublicKey)
			if (k.publicKey) this.setRecipientPublicKey(k.publicKey)
			if (k.recipientPrivateKey) this.setRecipientPrivateKey(k.recipientPrivateKey)
			if (k.privateKey) this.setRecipientPrivateKey(k.privateKey)
			this.curve = k.curve || curve || (k.recipientPublicKey?.algorithm as any)?.namedCurve || (k.publicKey?.algorithm as any)?.namedCurve || 'P-256'
		} else {
			if (recipientPublicKeyOrPair) this.setRecipientPublicKey(recipientPublicKeyOrPair as CryptoKey)
			if (recipientPrivateKey) this.setRecipientPrivateKey(recipientPrivateKey)
			this.curve = curve
		}
	}

	setRecipientPublicKey(key: CryptoKey): void {
		if (key && (key.type !== 'public' || (key.algorithm && key.algorithm.name !== 'ECDH'))) {
			throw new Error(`[CECDHEncryptionProvider] Invalid recipient public key: expected a 'public' ECDH CryptoKey, but received a '${key.type}' key with algorithm '${key.algorithm?.name}'.`)
		}
		this.recipientPublicKey = key
	}

	getRecipientPublicKey(): CryptoKey | undefined {
		return this.recipientPublicKey
	}

	setRecipientPrivateKey(key: CryptoKey): void {
		if (key && (key.type !== 'private' || (key.algorithm && key.algorithm.name !== 'ECDH'))) {
			throw new Error(`[CECDHEncryptionProvider] Invalid recipient private key: expected a 'private' ECDH CryptoKey, but received a '${key.type}' key with algorithm '${key.algorithm?.name}'.`)
		}
		this.recipientPrivateKey = key
	}

	getRecipientPrivateKey(): CryptoKey | undefined {
		return this.recipientPrivateKey
	}

	getCurve(): TECDHCurve {
		return this.curve
	}

	override clearKeys(): void {
		super.clearKeys()
		this.recipientPublicKey = undefined
		this.recipientPrivateKey = undefined
	}

	// ── Static Key Pair Utilities ────────────────────────────────────────────

	static async generateKeyPair(curve: TECDHCurve = 'P-256', extractable: boolean = false): Promise<IKeyPair> {
		return await CKeyManager.generateECDHKeyPair(curve, extractable)
	}

	static async exportPublicKey(key: CryptoKey): Promise<JsonWebKey> {
		return await CKeyManager.exportPublicKey(key)
	}

	static async exportPrivateKey(key: CryptoKey): Promise<JsonWebKey> {
		return await CKeyManager.exportPrivateKey(key)
	}

	static async importPublicKey(jwk: JsonWebKey, curve?: TECDHCurve): Promise<CryptoKey> {
		const targetCurve = (curve || jwk.crv || 'P-256') as TECDHCurve
		return await CKeyManager.importPublicKey(jwk, { name: 'ECDH', namedCurve: targetCurve })
	}

	static async importPrivateKey(jwk: JsonWebKey, curve?: TECDHCurve, extractable: boolean = false): Promise<CryptoKey> {
		const targetCurve = (curve || jwk.crv || 'P-256') as TECDHCurve
		return await CKeyManager.importPrivateKey(jwk, { name: 'ECDH', namedCurve: targetCurve }, extractable)
	}

	static async importPublicKeyFromPEM(pem: string, curve: TECDHCurve = 'P-256'): Promise<CryptoKey> {
		return await CKeyManager.importPublicKeyFromPEM(pem, 'ECDH', curve)
	}

	static async importPrivateKeyFromPEM(pem: string, curve: TECDHCurve = 'P-256', extractable: boolean = false): Promise<CryptoKey> {
		return await CKeyManager.importPrivateKeyFromPEM(pem, 'ECDH', curve, 'SHA-256', extractable)
	}

	static async exportPublicKeyToPEM(key: CryptoKey): Promise<string> {
		return await CKeyManager.exportPublicKeyToPEM(key)
	}

	static async exportPrivateKeyToPEM(key: CryptoKey): Promise<string> {
		return await CKeyManager.exportPrivateKeyToPEM(key)
	}

	static override isEncrypted(payload: any): boolean {
		if (!payload || typeof payload !== 'object') return false
		return payload.__encrypted === true && typeof payload.ciphertext === 'string' && typeof payload.iv === 'string' && !!payload.epk && typeof payload.epk === 'object'
	}

	override isEncrypted(payload: any): boolean {
		return CECDHEncryptionProvider.isEncrypted(payload)
	}

	private async _resolvePublicKeyAndKid(options?: IEncryptionContext): Promise<{ publicKey: CryptoKey; kid?: string; curve: TECDHCurve }> {
		const effectiveKeys = options?.keys || this.keys
		const explicitPub = (options?.publicKey as CryptoKey) || (options?.recipientPublicKey as CryptoKey)
		const explicitKid = options?.kid || options?.keyId || options?.activeKid
		const targetKid = explicitKid || this.activeKid || this._configuredKid

		const finalize = async (pub: CryptoKey, kid?: string) => {
			const curve = (options?.curve as TECDHCurve) || ((pub.algorithm as any)?.namedCurve as TECDHCurve) || this.curve
			if (!CURVE_BIT_LENGTH[curve]) {
				throw new Error(`[CECDHEncryptionProvider] Unsupported curve: '${curve}'. Supported curves are P-256, P-384, P-521.`)
			}
			await verifyPinnedRecipientKey(pub, kid, options, this._getAsymmetricSecurityDefaults())
			return { publicKey: pub, kid, curve }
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
					throw new Error(`[CECDHEncryptionProvider] Active kid '${targetKid}' not found in keyring keys.`)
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
			const pub = resolved?.recipientPublicKey || resolved?.publicKey || (resolved?.type === 'public' ? resolved : undefined)
			if (pub) {
				if (pub.type !== 'public' || (pub.algorithm && pub.algorithm.name !== 'ECDH')) {
					throw new Error(`[CECDHEncryptionProvider] Invalid recipient public key: expected a 'public' ECDH CryptoKey.`)
				}
				return finalize(pub, resolvedKid)
			}
		}

		if (this.recipientPublicKey) {
			return finalize(this.recipientPublicKey, resolvedKid)
		}

		throw new Error('[CECDHEncryptionProvider] No recipient ECDH public key provided for encryption.')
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
		} else if (this.recipientPrivateKey) {
			candidate = this.recipientPrivateKey
		} else if (effectiveKeys && !payload?.kid) {
			const kids = Object.keys(effectiveKeys)
			if (kids.length > 0) candidate = effectiveKeys[kids[0]]
		}

		if (candidate) {
			const resolved = typeof candidate === 'function' ? await candidate() : candidate
			const priv = resolved?.recipientPrivateKey || resolved?.privateKey || (resolved?.type === 'private' ? resolved : undefined)
			if (priv) {
				if (priv.type !== 'private' || (priv.algorithm && priv.algorithm.name !== 'ECDH')) {
					throw new Error(`[CECDHEncryptionProvider] Invalid recipient private key: expected a 'private' ECDH CryptoKey.`)
				}
				return priv
			}
		}

		throw new Error('[CECDHEncryptionProvider] No recipient ECDH private key provided for decryption.')
	}

	// ── Value-Level Cryptographic Methods ────────────────────────────────────

	/**
	 * Encrypts a single value into an ECDH+HKDF+AES-GCM envelope.
	 */
	async encryptValue(data: any, options?: IEncryptionContext): Promise<IEncryptedPayload> {
		const { publicKey: targetPubKey, kid, curve } = await this._resolvePublicKeyAndKid(options)
		const subtle = getSubtleCrypto()

		// 1. Generate ephemeral ECDH keypair
		const ephemeralPair = (await subtle.generateKey(
			{ name: 'ECDH', namedCurve: curve },
			true,
			['deriveKey', 'deriveBits']
		)) as CryptoKeyPair

		// 2. Perform ECDH key agreement to derive shared secret bits
		const sharedSecretBits = await subtle.deriveBits(
			{ name: 'ECDH', public: targetPubKey },
			ephemeralPair.privateKey,
			CURVE_BIT_LENGTH[curve]
		)

		let hkdfBaseKey: CryptoKey
		try {
			hkdfBaseKey = await subtle.importKey(
				'raw',
				sharedSecretBits,
				'HKDF',
				false,
				['deriveKey']
			)
		} finally {
			new Uint8Array(sharedSecretBits).fill(0)
		}

		const saltBytes = CKeyManager.randomBytes(16)
		const dataKey = await subtle.deriveKey(
			{
				name: 'HKDF',
				salt: saltBytes as BufferSource,
				info: resolveInfoBytes(options?.info, 'katlux-ecdh-aes-gcm') as BufferSource,
				hash: 'SHA-256'
			},
			hkdfBaseKey,
			{ name: 'AES-GCM', length: 256 },
			false,
			['encrypt', 'decrypt']
		)

		// 4. Encrypt payload with AES-GCM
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

		// 5. Export ephemeral public key
		const epkJwk = await subtle.exportKey('jwk', ephemeralPair.publicKey)

		const envelope: IEncryptedPayload = {
			__encrypted: true,
			ciphertext: CKeyManager.toBase64(ciphertextBuffer),
			iv: CKeyManager.toBase64(iv),
			epk: epkJwk,
			salt: CKeyManager.toBase64(saltBytes),
			alg: `ECDH-${curve}+AES-GCM-256`,
			...(kid ? { kid } : {}),
			...(hasAad ? { aad: true } : {})
		}
		return signAsymmetricEnvelope(envelope, options, this._getAsymmetricSecurityDefaults())
	}

	/**
	 * Encrypts multiple designated fields of a record using a single ephemeral ECDH keypair and shared DEK.
	 */
	private async encryptFieldsWithSharedDEK(
		data: Record<string, any>,
		fieldsToEncrypt: string[],
		options?: IEncryptionContext
	): Promise<Record<string, any>> {
		if (fieldsToEncrypt.length === 0) {
			return { ...data }
		}

		const { publicKey: targetPubKey, kid, curve } = await this._resolvePublicKeyAndKid(options)
		const subtle = getSubtleCrypto()

		// 1. Generate ephemeral ECDH keypair once for this record
		const ephemeralPair = (await subtle.generateKey(
			{ name: 'ECDH', namedCurve: curve },
			true,
			['deriveKey', 'deriveBits']
		)) as CryptoKeyPair

		// 2. Perform ECDH key agreement to derive shared secret bits
		const sharedSecretBits = await subtle.deriveBits(
			{ name: 'ECDH', public: targetPubKey },
			ephemeralPair.privateKey,
			CURVE_BIT_LENGTH[curve]
		)

		let hkdfBaseKey: CryptoKey
		try {
			hkdfBaseKey = await subtle.importKey(
				'raw',
				sharedSecretBits,
				'HKDF',
				false,
				['deriveKey']
			)
		} finally {
			new Uint8Array(sharedSecretBits).fill(0)
		}

		const saltBytes = CKeyManager.randomBytes(16)
		const dataKey = await subtle.deriveKey(
			{
				name: 'HKDF',
				salt: saltBytes as BufferSource,
				info: resolveInfoBytes(options?.info, 'katlux-ecdh-aes-gcm') as BufferSource,
				hash: 'SHA-256'
			},
			hkdfBaseKey,
			{ name: 'AES-GCM', length: 256 },
			false,
			['encrypt', 'decrypt']
		)

		// 3. Export ephemeral public key once
		const epkJwk = await subtle.exportKey('jwk', ephemeralPair.publicKey)
		const saltBase64 = CKeyManager.toBase64(saltBytes)
		const alg = `ECDH-${curve}+AES-GCM-256`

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

			const fieldEnvelope: IEncryptedPayload = {
				__encrypted: true,
				ciphertext: CKeyManager.toBase64(ciphertextBuffer),
				iv: CKeyManager.toBase64(iv),
				epk: epkJwk,
				salt: saltBase64,
				alg,
				...(kid ? { kid } : {}),
				...(hasAad ? { aad: true } : {})
			}
			safeSetProperty(result, field, await signAsymmetricEnvelope(fieldEnvelope, options, this._getAsymmetricSecurityDefaults()))
		}
		return result
	}

	/**
	 * Derives the AES-GCM data key for a given ECDH envelope.
	 */
	private async deriveDecryptionKey(payload: IEncryptedPayload, options?: IEncryptionContext): Promise<CryptoKey> {
		const targetPrivKey = await this._resolvePrivateKeyForDecrypt(payload, options)

		if (payload.alg && !payload.alg.startsWith('ECDH')) {
			throw new Error(`[CECDHEncryptionProvider] Unsupported or mismatched algorithm: expected 'ECDH', got '${payload.alg}'`)
		}

		if (!payload.epk || typeof payload.epk !== 'object') {
			throw new Error('[CECDHEncryptionProvider] Decryption rejected: missing or invalid epk in envelope')
		}
		if (!payload.iv) {
			throw new Error('[CECDHEncryptionProvider] Decryption rejected: missing IV in envelope')
		}

		const subtle = getSubtleCrypto()
		try {
			const epkJwk: JsonWebKey = payload.epk
			const curve = (epkJwk.crv as TECDHCurve) || this.curve
			if (!CURVE_BIT_LENGTH[curve]) {
				throw new Error(`[CECDHEncryptionProvider] Unsupported envelope curve: '${curve}'. Supported curves are P-256, P-384, P-521.`)
			}
			const ephemeralPublicKey = await subtle.importKey(
				'jwk',
				epkJwk,
				{ name: 'ECDH', namedCurve: curve },
				false,
				[]
			)

			const sharedSecretBits = await subtle.deriveBits(
				{ name: 'ECDH', public: ephemeralPublicKey },
				targetPrivKey,
				CURVE_BIT_LENGTH[curve]
			)

			let hkdfBaseKey: CryptoKey
			try {
				hkdfBaseKey = await subtle.importKey(
					'raw',
					sharedSecretBits,
					'HKDF',
					false,
					['deriveKey']
				)
			} finally {
				new Uint8Array(sharedSecretBits).fill(0)
			}

			const saltBytes = payload.salt ? CKeyManager.fromBase64(payload.salt) : new Uint8Array(16)
			return await subtle.deriveKey(
				{
					name: 'HKDF',
					salt: saltBytes as BufferSource,
					info: resolveInfoBytes(options?.info, 'katlux-ecdh-aes-gcm') as BufferSource,
					hash: 'SHA-256'
				},
				hkdfBaseKey,
				{ name: 'AES-GCM', length: 256 },
				false,
				['decrypt']
			)
		} catch (err: any) {
			if (err.message && err.message.startsWith('[CECDHEncryptionProvider]')) throw err
			throw new Error(`[CECDHEncryptionProvider] Decryption failed: ${err?.message || 'Invalid key agreement or tampered ciphertext'}`)
		}
	}

	/**
	 * Decrypts ciphertext buffer using a derived data key.
	 */
	private async decryptCiphertextWithKey(payload: IEncryptedPayload, dataKey: CryptoKey, options?: IEncryptionContext): Promise<any> {
		const subtle = getSubtleCrypto()
		try {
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
				'CECDHEncryptionProvider',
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

			try {
				const jsonString = textDecoder.decode(decryptedBuffer)
				return JSON.parse(jsonString)
			} finally {
				new Uint8Array(decryptedBuffer).fill(0)
			}
		} catch (err: any) {
			if (err instanceof SyntaxError) {
				throw new SyntaxError('[CECDHEncryptionProvider] Decryption failed: Malformed JSON payload.')
			}
			if (err.message && err.message.startsWith('[CECDHEncryptionProvider]')) throw err
			throw new Error(`[CECDHEncryptionProvider] Decryption failed: ${err?.message || 'Invalid key agreement or tampered ciphertext'}`)
		}
	}

	/**
	 * Decrypts a single ECDH+HKDF+AES-GCM envelope back into its plaintext.
	 */
	async decryptValue(payload: IEncryptedPayload, options?: IEncryptionContext): Promise<any> {
		const metaErr = this._validateEnvelopeMetadata(payload, options)
		if (metaErr) throw metaErr

		await verifyAsymmetricEnvelopeSignature('CECDHEncryptionProvider', payload, options, this._getAsymmetricSecurityDefaults())

		const dataKey = await this.deriveDecryptionKey(payload, options)
		return await this.decryptCiphertextWithKey(payload, dataKey, options)
	}

	override async encrypt(data: any, options?: IEncryptionContext): Promise<any> {
		if (data === undefined || data === null) return data
		if (this.isEncrypted(data)) return data

		// 1. Array of items
		if (Array.isArray(data)) {
			if ((options?.fields && options.fields.length > 0) || options?.valueEncryption === true) {
				return Promise.all(data.map(item => this.encrypt(item, options)))
			}
			return this.encryptValue(data, options)
		}

		// 2. Object with fields or valueEncryption
		if (typeof data === 'object' && !(data instanceof Uint8Array) && !(data instanceof ArrayBuffer)) {
			if (options?.fields && options.fields.length > 0) {
				const fieldsToEncrypt = options.fields.filter(
					field => Object.prototype.hasOwnProperty.call(data, field) &&
						data[field] !== undefined &&
						data[field] !== null &&
						!this.isEncrypted(data[field])
				)
				return this.encryptFieldsWithSharedDEK(data, fieldsToEncrypt, options)
			}

			if (options?.valueEncryption === true) {
				const fieldsToEncrypt = Object.keys(data).filter(
					field => Object.prototype.hasOwnProperty.call(data, field) &&
						data[field] !== undefined &&
						data[field] !== null &&
						!this.isEncrypted(data[field])
				)
				return this.encryptFieldsWithSharedDEK(data, fieldsToEncrypt, options)
			}
		}

		return this.encryptValue(data, options)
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
				const err = new Error('[CECDHEncryptionProvider] Strict decryption violation: empty object payload is not encrypted under strict mode.')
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

			const keyCache: Map<string, CryptoKey> = (options as any)?._batchKeyCache || new Map<string, CryptoKey>()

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
						await verifyAsymmetricEnvelopeSignature('CECDHEncryptionProvider', fieldPayload, fieldOptions, this._getAsymmetricSecurityDefaults())
						const epk = fieldPayload.epk
						const cacheKey = `${fieldPayload.kid || ''}:${epk?.crv || ''}:${epk?.x || ''}:${epk?.y || ''}:${fieldPayload.salt || ''}`
						let dataKey = keyCache.get(cacheKey)
						if (!dataKey) {
							dataKey = await this.deriveDecryptionKey(fieldPayload, fieldOptions)
							keyCache.set(cacheKey, dataKey)
						}
						safeSetProperty(result, key, await this.decryptCiphertextWithKey(fieldPayload, dataKey, fieldOptions))
						mutated = true
					} catch (err: any) {
						safeSetProperty(result, key, this._handleDecryptError(err, result, key, fieldPayload, rowIndex, fieldOptions))
						mutated = true
					}
				}
			}
			return mutated ? result : payload
		}

		if (options?.strict) {
			const err = new Error('[CECDHEncryptionProvider] Strict decryption violation: unencrypted primitive or non-envelope payload cannot be accepted under strict mode.')
			return this._handleDecryptError(err, payload, '', payload, rowIndex, options)
		}

		return payload
	}

	override async decrypt(payload: any, options?: IEncryptionContext): Promise<any> {
		return this._decryptItem(payload, options, undefined)
	}
}
