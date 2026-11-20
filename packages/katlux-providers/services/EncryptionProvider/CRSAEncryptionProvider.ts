import type {
	IBaseEncryptionProviderOptions,
	IEncryptedPayload,
	IEncryptionContext,
	IEncryptionOperationOptions,
	IKeyPair,
	TKeyProvider
} from './types'
import { AEncryptionProvider, type IDecryptBatchSession, type IEncryptRecordSession } from './AEncryptionProvider'
import { CKeyManager } from './CKeyManager'
import { getSubtleCrypto, getSafeKeyIdentifier } from './cryptoUtils'
import { combineCiphertextAndTag, verifyPinnedRecipientKey } from './encryptionHelpers'

interface IRsaKeyMaterial extends IEncryptRecordSession {
	dataKey: CryptoKey
	wrappedKeyBase64: string
	alg: string
	kid?: string
	sharedKey: boolean
}

interface IRsaDecryptBatchSession extends IDecryptBatchSession {
	keyCache: Map<string, Promise<CryptoKey>>
}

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
	protected override _usesAsymmetricEnvelopeSignature = true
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
		publicKeyOrPair?: CryptoKey | IKeyPair | (IBaseEncryptionProviderOptions & Pick<IEncryptionOperationOptions, 'publicKey' | 'privateKey' | 'recipientPublicKey' | 'recipientPrivateKey'>),
		privateKey?: CryptoKey
	) {
		const isOptsObj = Boolean(publicKeyOrPair && typeof publicKeyOrPair === 'object' && !('algorithm' in publicKeyOrPair))
		super(undefined, isOptsObj ? (publicKeyOrPair as IBaseEncryptionProviderOptions) : undefined)
		this.defaultAllowedAlgorithms = [
			'RSA-OAEP-4096+AES-GCM-256',
			'RSA-OAEP-2048+AES-GCM-256',
			'RSA-OAEP'
		]
		if (isOptsObj) {
			const k = publicKeyOrPair as IBaseEncryptionProviderOptions & Pick<IEncryptionOperationOptions, 'publicKey' | 'privateKey' | 'recipientPublicKey' | 'recipientPrivateKey'>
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

	protected override _assertSupportedEnvelopeAlgorithm(alg?: string): void {
		if (alg && !alg.startsWith('RSA-OAEP')) {
			throw new Error(`[CRSAEncryptionProvider] Unsupported or mismatched algorithm: expected 'RSA-OAEP', got '${alg}'`)
		}
	}

	private async _createEphemeralRsaKeyMaterial(
		options: IEncryptionContext | undefined,
		sharedKey: boolean
	): Promise<IRsaKeyMaterial> {
		const { publicKey: pubKey, kid } = await this._resolvePublicKeyAndKid(options)
		const subtle = getSubtleCrypto()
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

		const modulusLength = (pubKey.algorithm as RsaHashedKeyAlgorithm)?.modulusLength || 4096
		return {
			dataKey,
			wrappedKeyBase64: CKeyManager.toBase64(wrappedKeyBuffer),
			alg: `RSA-OAEP-${modulusLength}+AES-GCM-256`,
			kid,
			sharedKey
		}
	}

	protected override async _beginEncryptRecordSession(options?: IEncryptionContext): Promise<IRsaKeyMaterial> {
		return this._createEphemeralRsaKeyMaterial(options, true)
	}

	protected override async _resolveEncryptKeyMaterial(
		options?: IEncryptionContext,
		session?: IEncryptRecordSession
	): Promise<IRsaKeyMaterial> {
		if (session) return session as IRsaKeyMaterial
		return this._createEphemeralRsaKeyMaterial(options, false)
	}

	protected override async _sealPayload(
		plaintextBytes: Uint8Array,
		keyMaterial: IRsaKeyMaterial,
		aadBytes: Uint8Array | undefined
	): Promise<IEncryptedPayload> {
		const subtle = getSubtleCrypto()
		const iv = CKeyManager.randomBytes(12)
		const encryptParams: AesGcmParams = {
			name: 'AES-GCM',
			iv: iv as BufferSource
		}
		if (aadBytes) {
			encryptParams.additionalData = aadBytes as BufferSource
		}

		const ciphertextBuffer = await subtle.encrypt(
			encryptParams,
			keyMaterial.dataKey,
			plaintextBytes as BufferSource
		)

		return {
			__encrypted: true,
			ciphertext: CKeyManager.toBase64(ciphertextBuffer),
			iv: CKeyManager.toBase64(iv),
			wrappedKey: keyMaterial.wrappedKeyBase64,
			...(keyMaterial.sharedKey ? { sharedKey: true } : {}),
			alg: keyMaterial.alg,
			...(keyMaterial.kid ? { kid: keyMaterial.kid } : {}),
			...(aadBytes ? { aad: true } : {})
		}
	}

	protected override _beginDecryptBatchSession(): IRsaDecryptBatchSession {
		const keyCache = new Map<string, Promise<CryptoKey>>()
		return {
			keyCache,
			dispose: () => {
				keyCache.clear()
			}
		}
	}

	protected override _prepareFieldDecryptContext(
		item: Record<string, any>,
		_field: string,
		payload: IEncryptedPayload,
		options?: IEncryptionContext
	): { payload: IEncryptedPayload; options?: IEncryptionContext } {
		if (!payload.wrappedKey && item.wrappedKey) {
			return { payload: { ...payload, wrappedKey: item.wrappedKey }, options }
		}
		return { payload, options }
	}

	protected override _finalizeDecryptedRecord(
		item: Record<string, any>,
		result: Record<string, any>
	): void {
		const firstSharedField = Object.values(item).find(
			f => f && typeof f === 'object' && (f as any).sharedKey === true && (f as any).wrappedKey
		) as any
		if (item.wrappedKey && !firstSharedField?.preserveDomainWrappedKey && firstSharedField?.wrappedKey === item.wrappedKey) {
			delete result.wrappedKey
		}
	}

	protected override async _resolveDecryptKeyMaterial(
		payload: IEncryptedPayload,
		options?: IEncryptionContext,
		session?: IDecryptBatchSession
	): Promise<CryptoKey> {
		if (!payload.wrappedKey) {
			throw new Error('[CRSAEncryptionProvider] Decryption rejected: missing wrappedKey in envelope')
		}
		const privKey = await this._resolvePrivateKeyForDecrypt(payload, options)
		const unwrap = async (): Promise<CryptoKey> => {
			const subtle = getSubtleCrypto()
			const wrappedKeyBytes = CKeyManager.fromBase64(payload.wrappedKey!)
			const unwrappedRawKey = await subtle.decrypt(
				{ name: 'RSA-OAEP' },
				privKey,
				wrappedKeyBytes as BufferSource
			)
			try {
				return await subtle.importKey(
					'raw',
					unwrappedRawKey,
					{ name: 'AES-GCM' },
					false,
					['decrypt']
				)
			} finally {
				new Uint8Array(unwrappedRawKey).fill(0)
			}
		}

		const rsaSession = session as IRsaDecryptBatchSession | undefined
		if (rsaSession?.keyCache) {
			const cacheKey = `${payload.kid || ''}:${getSafeKeyIdentifier(privKey)}:${payload.wrappedKey}`
			let cached = rsaSession.keyCache.get(cacheKey)
			if (!cached) {
				cached = unwrap().catch(err => {
					rsaSession.keyCache.delete(cacheKey)
					throw err
				})
				rsaSession.keyCache.set(cacheKey, cached)
			}
			return await cached
		}

		return await unwrap()
	}

	protected override async _unsealPayload(
		payload: IEncryptedPayload,
		dataKey: CryptoKey,
		aadBytes: Uint8Array | undefined
	): Promise<ArrayBuffer> {
		const subtle = getSubtleCrypto()
		const iv = CKeyManager.fromBase64(payload.iv!)
		const ciphertextBytes = combineCiphertextAndTag(payload.ciphertext, payload.tag, 16, 'CRSAEncryptionProvider')
		const decryptParams: AesGcmParams = {
			name: 'AES-GCM',
			iv: iv as BufferSource
		}
		if (aadBytes) {
			decryptParams.additionalData = aadBytes as BufferSource
		}
		return await subtle.decrypt(
			decryptParams,
			dataKey,
			ciphertextBytes as BufferSource
		)
	}
}
