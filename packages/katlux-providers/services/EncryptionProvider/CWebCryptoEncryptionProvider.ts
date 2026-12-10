import type {
	IBaseEncryptionProviderOptions,
	IEncryptedPayload,
	IEncryptionContext,
	TKeyProvider,
	TCbcKeyProvider,
	IKeyPair,
	IKDFOptions,
	TKdfStrategy
} from './types'
import { AEncryptionProvider } from './AEncryptionProvider'
import { CKeyManager } from './CKeyManager'
import { combineCiphertextAndTag } from './encryptionHelpers'
import {
	getSubtleCrypto,
	textEncoder,
	getSafeKeyIdentifier,
	getLruCacheEntry,
	setLruCacheEntry,
	assertValidKdfSalt,
	resolveAndValidatePbkdf2Iterations,
	resolveCachedSaltDerivation,
	isCryptoKeyLike,
	isBinaryKeyMaterial,
	toKeyUint8Array
} from './cryptoUtils'

interface IResolvedWebCryptoKey {
	cryptoKey: CryptoKey
	salt?: string
	kdf?: string
	iter?: number
	hash?: string
	infoKey?: string
	keyId?: string
}

export type ICWebCryptoOptions = IBaseEncryptionProviderOptions

/**
 * Zero-dependency AES-256-GCM cipher provider using native Web Crypto API (crypto.subtle).
 *
 * E2EE Threat Model Scope:
 * - Purpose: Provides client-side End-to-End Encryption (E2EE) to safeguard GDPR and tenant
 *   records against database and server-side data breaches in multi-tenant SaaS systems.
 * - Multi-User Key Sharing: Authorized users in the same tenant encrypt/decrypt shared data
 *   based on database roles that distribute symmetric or wrapped keys.
 * - Non-Goals: Client-side trojan, keylogger, or DOM-scraping malware defense is out of scope
 *   and remains the responsibility of the client endpoint device owner.
 */
export class CWebCryptoEncryptionProvider extends AEncryptionProvider<IResolvedWebCryptoKey, CryptoKey> {
	private _defaultKdf: TKdfStrategy = 'pbkdf2'
	private _maxAllowedIterations?: number
	private _cachedKey?: CryptoKey

	protected override _getActiveDecryptionKey(): TKeyProvider | IKeyPair | undefined {
		return this._cachedKey
	}
	private _kdfOptions?: IKDFOptions
	private _cachedSalt?: string
	private _cachedKdf?: string
	private _cachedIter?: number
	private _cachedHash?: string
	private _cachedInfoKey?: string
	private _cachedKeyId?: string
	private _decryptSaltCache: Map<string, Promise<IResolvedWebCryptoKey>> = new Map()
	private _decryptKeyCache: Map<string, IResolvedWebCryptoKey> = new Map()
	private _encryptSaltCache: Map<string, Promise<IResolvedWebCryptoKey>> = new Map()
	private _keyringCache: Map<string, IResolvedWebCryptoKey> = new Map()
	private _inflightKeyCache: Map<string, Promise<IResolvedWebCryptoKey>> = new Map()

	private _clearCaches(): void {
		this._cachedKey = undefined
		this._cachedSalt = undefined
		this._cachedKdf = undefined
		this._cachedIter = undefined
		this._cachedHash = undefined
		this._cachedInfoKey = undefined
		this._cachedKeyId = undefined
		this._decryptSaltCache.clear()
		this._decryptKeyCache.clear()
		this._encryptSaltCache.clear()
		this._keyringCache.clear()
		this._inflightKeyCache.clear()
	}

	override setDefaultKey(key: TKeyProvider): void {
		super.setDefaultKey(key)
		this._clearCaches()
	}

	override clearKeys(): void {
		super.clearKeys()
		this._clearCaches()
	}

	override setKeyring(keys: Record<string, TKeyProvider | IKeyPair>, activeKid?: string): void {
		super.setKeyring(keys, activeKid)
		this._clearCaches()
	}

	/** Static options-object constructor for `CWebCryptoEncryptionProvider`. */
	static create(options: ICWebCryptoOptions & { key?: TKeyProvider } = {}): CWebCryptoEncryptionProvider {
		const { key, ...rest } = options
		return new CWebCryptoEncryptionProvider(key, rest)
	}

	constructor(key?: TKeyProvider, options?: ICWebCryptoOptions) {
		super(key, options)
		if (options) {
			if (options.maxAllowedIterations !== undefined) {
				this._maxAllowedIterations = options.maxAllowedIterations
			}
			this._defaultKdf = options.kdf || 'pbkdf2'
			if (this._defaultKdf !== 'none') {
				this._kdfOptions = {
					kdf: this._defaultKdf,
					iterations: options.kdfIterations,
					hash: options.kdfHash,
					salt: options.kdfSalt,
					info: options.info
				}
			}
		}
	}

	/**
	 * Derives or returns a CryptoKey for encryption or decryption.
	 * Strictly isolates outbound encryption caches from inbound decryption caches.
	 */
	private async resolveCryptoKey(
		keyProvider?: TCbcKeyProvider | IKeyPair,
		kdfOverride?: 'none' | 'pbkdf2' | 'hkdf',
		saltOverride?: string | Uint8Array | ArrayBuffer,
		options?: IEncryptionContext,
		iterationsOverride?: number,
		isEncrypt: boolean = false
	): Promise<IResolvedWebCryptoKey> {
		if (!isEncrypt) {
			return await this._resolveDecryptCryptoKey(keyProvider, kdfOverride, saltOverride, options, iterationsOverride)
		}
		return await this._resolveEncryptCryptoKey(keyProvider, kdfOverride, saltOverride, options, iterationsOverride)
	}

	private async _resolveDecryptCryptoKey(
		keyProvider?: TCbcKeyProvider | IKeyPair,
		kdfOverride?: 'none' | 'pbkdf2' | 'hkdf',
		saltOverride?: string | Uint8Array | ArrayBuffer,
		options?: IEncryptionContext,
		iterationsOverride?: number
	): Promise<IResolvedWebCryptoKey> {
		const rawKey = await this.resolveRawKey(keyProvider)
		const currentKeyId = getSafeKeyIdentifier(rawKey)

		// Direct CryptoKey provided (never writes to outbound encryption caches)
		if (isCryptoKeyLike(rawKey)) {
			const cacheKey = `direct:${currentKeyId}`
			const cached = getLruCacheEntry(this._decryptKeyCache, cacheKey)
			if (cached) return cached
			const res: IResolvedWebCryptoKey = { cryptoKey: rawKey, kdf: 'direct', keyId: currentKeyId }
			setLruCacheEntry(this._decryptKeyCache, cacheKey, res)
			return res
		}

		// Raw 32-byte binary key (never writes to outbound encryption caches)
		if (isBinaryKeyMaterial(rawKey)) {
			const cacheKey = `raw:${currentKeyId}`
			const cached = getLruCacheEntry(this._decryptKeyCache, cacheKey)
			if (cached) return cached
			const rawBytes = toKeyUint8Array(rawKey)
			if (rawBytes.byteLength !== 32) {
				throw new Error(
					`[CWebCryptoEncryptionProvider] Binary key for AES-GCM-256 must be exactly 32 bytes (256 bits). Received ${rawBytes.byteLength} bytes.`
				)
			}
			const subtle = getSubtleCrypto()
			const cryptoKey = await subtle.importKey(
				'raw',
				rawBytes as BufferSource,
				{ name: 'AES-GCM' },
				false,
				['encrypt', 'decrypt']
			)
			const res: IResolvedWebCryptoKey = { cryptoKey, kdf: 'raw', keyId: currentKeyId }
			setLruCacheEntry(this._decryptKeyCache, cacheKey, res)
			return res
		}

		const passphrase = rawKey as string
		const kdf = (kdfOverride || options?.kdf || this._defaultKdf || 'pbkdf2').toLowerCase() as 'none' | 'pbkdf2' | 'hkdf'
		this._assertKdfAllowed(kdf, false, options)

		if (kdf === 'pbkdf2') {
			assertValidKdfSalt(kdf, saltOverride, '[CWebCryptoEncryptionProvider]')
			const iterations = resolveAndValidatePbkdf2Iterations({
				iterationsOverride,
				optionsIterations: options?.kdfIterations,
				defaultIterations: this._kdfOptions?.iterations,
				optionsMaxAllowed: options?.maxAllowedIterations,
				providerMaxAllowed: this._maxAllowedIterations,
				context: '[CWebCryptoEncryptionProvider]'
			})
			const hash = options?.kdfHash || this._kdfOptions?.hash || 'SHA-256'
			const saltKey = typeof saltOverride === 'string' ? saltOverride : CKeyManager.toBase64(saltOverride!)
			const compoundKey = `${currentKeyId}:pbkdf2:${iterations}:${hash.toLowerCase()}:${saltKey}`

			return await resolveCachedSaltDerivation({
				cache: this._decryptSaltCache,
				compoundKey,
				useSlotBudget: true,
				options,
				deriveTask: async () => {
					const derived = await CKeyManager.deriveKey(passphrase, {
						kdf: 'pbkdf2',
						salt: saltOverride,
						iterations,
						hash,
						maxAllowedIterations: options?.maxAllowedIterations ?? this._maxAllowedIterations
					})
					return { cryptoKey: derived.key, salt: derived.salt, kdf: 'PBKDF2', iter: iterations, hash, keyId: currentKeyId }
				}
			})
		}

		if (kdf === 'hkdf') {
			assertValidKdfSalt(kdf, saltOverride, '[CWebCryptoEncryptionProvider]')
			console.warn(
				'[CWebCryptoEncryptionProvider] ADVISORY: HKDF is designed for high-entropy input key material (IKM), ' +
				'not low-entropy human passphrases. Use "pbkdf2" for password-derived encryption.'
			)
			const hash = options?.kdfHash || this._kdfOptions?.hash || 'SHA-256'
			const info = options?.info || this._kdfOptions?.info
			const infoKey = info ? (typeof info === 'string' ? info : CKeyManager.toBase64(info)) : ''
			const saltKey = typeof saltOverride === 'string' ? saltOverride : CKeyManager.toBase64(saltOverride!)
			const compoundKey = `${currentKeyId}:hkdf:${hash.toLowerCase()}:${infoKey}:${saltKey}`

			return await resolveCachedSaltDerivation({
				cache: this._decryptSaltCache,
				compoundKey,
				useSlotBudget: false,
				options,
				deriveTask: async () => {
					const derived = await CKeyManager.deriveKey(passphrase, {
						kdf: 'hkdf',
						salt: saltOverride,
						hash,
						info
					})
					return { cryptoKey: derived.key, salt: derived.salt, kdf: 'HKDF', hash, infoKey, keyId: currentKeyId }
				}
			})
		}

		// Legacy 'none' (SHA-256 digest directly — decryption-only with allowInsecureKdf: true)
		console.warn(
			'[CWebCryptoEncryptionProvider] WARNING: Decrypting a legacy envelope with no KDF ' +
			'(raw SHA-256 key derivation). This is cryptographically weak. Migrate to pbkdf2 or hkdf.'
		)
		const noneCacheKey = `none:${currentKeyId}`
		const cachedNone = getLruCacheEntry(this._decryptKeyCache, noneCacheKey)
		if (cachedNone) return cachedNone

		const subtle = getSubtleCrypto()
		const phraseBytes = textEncoder.encode(passphrase)
		let keyHash: ArrayBuffer
		try {
			keyHash = await subtle.digest('SHA-256', phraseBytes)
		} finally {
			phraseBytes.fill(0)
		}
		let cryptoKey: CryptoKey
		try {
			cryptoKey = await subtle.importKey(
				'raw',
				keyHash,
				{ name: 'AES-GCM' },
				false,
				['encrypt', 'decrypt']
			)
		} finally {
			new Uint8Array(keyHash).fill(0)
		}

		const res: IResolvedWebCryptoKey = { cryptoKey, kdf: 'none', keyId: currentKeyId }
		setLruCacheEntry(this._decryptKeyCache, noneCacheKey, res)
		return res
	}

	private async _resolveEncryptCryptoKey(
		keyProvider?: TCbcKeyProvider | IKeyPair,
		kdfOverride?: 'none' | 'pbkdf2' | 'hkdf',
		saltOverride?: string | Uint8Array | ArrayBuffer,
		options?: IEncryptionContext,
		iterationsOverride?: number
	): Promise<IResolvedWebCryptoKey> {
		const rawKey = await this.resolveRawKey(keyProvider)
		const currentKeyId = getSafeKeyIdentifier(rawKey)

		// Direct CryptoKey provided
		if (isCryptoKeyLike(rawKey)) {
			const res: IResolvedWebCryptoKey = { cryptoKey: rawKey, kdf: 'direct', keyId: currentKeyId }
			setLruCacheEntry(this._keyringCache, currentKeyId, res)
			if (!keyProvider || keyProvider === this.defaultKey) {
				this._cachedKey = rawKey
				this._cachedKdf = 'direct'
				this._cachedKeyId = currentKeyId
			}
			return res
		}

		if (isBinaryKeyMaterial(rawKey)) {
			const rawBytes = toKeyUint8Array(rawKey)
			const cached = getLruCacheEntry(this._keyringCache, currentKeyId)
			if (cached && cached.kdf === 'raw') {
				return cached
			}
			if (!keyProvider && this._cachedKey && this._cachedKdf === 'raw' && this._cachedKeyId === currentKeyId) {
				return { cryptoKey: this._cachedKey, kdf: 'raw', keyId: this._cachedKeyId }
			}
			if (rawBytes.byteLength !== 32) {
				throw new Error(
					`[CWebCryptoEncryptionProvider] Binary key for AES-GCM-256 must be exactly 32 bytes (256 bits). Received ${rawBytes.byteLength} bytes.`
				)
			}
			const subtle = getSubtleCrypto()
			const cryptoKey = await subtle.importKey(
				'raw',
				rawBytes as BufferSource,
				{ name: 'AES-GCM' },
				false,
				['encrypt', 'decrypt']
			)
			const res: IResolvedWebCryptoKey = { cryptoKey, kdf: 'raw', keyId: currentKeyId }
			setLruCacheEntry(this._keyringCache, currentKeyId, res)
			if (!keyProvider || keyProvider === this.defaultKey) {
				this._cachedKey = cryptoKey
				this._cachedKdf = 'raw'
				this._cachedKeyId = currentKeyId
			}
			return res
		}

		const passphrase = rawKey as string
		const kdf = (kdfOverride || options?.kdf || this._defaultKdf || 'pbkdf2').toLowerCase() as 'none' | 'pbkdf2' | 'hkdf'
		this._assertKdfAllowed(kdf, true, options)

		const explicitSalt = saltOverride || options?.kdfSalt
		const hash = options?.kdfHash || this._kdfOptions?.hash || 'SHA-256'

		// 1. PBKDF2
		if (kdf === 'pbkdf2') {
			const iterations = resolveAndValidatePbkdf2Iterations({
				iterationsOverride,
				optionsIterations: options?.kdfIterations,
				defaultIterations: this._kdfOptions?.iterations,
				optionsMaxAllowed: options?.maxAllowedIterations,
				providerMaxAllowed: this._maxAllowedIterations,
				context: '[CWebCryptoEncryptionProvider]'
			})

			if (explicitSalt) {
				const saltKey = typeof explicitSalt === 'string' ? explicitSalt : CKeyManager.toBase64(explicitSalt)
				const compoundKey = `${currentKeyId}:pbkdf2:${iterations}:${hash.toLowerCase()}:${saltKey}`
				return await resolveCachedSaltDerivation({
					cache: this._encryptSaltCache,
					compoundKey,
					useSlotBudget: false,
					deriveTask: async () => {
						const derived = await CKeyManager.deriveKey(passphrase, {
							kdf: 'pbkdf2',
							salt: explicitSalt,
							iterations,
							hash,
							maxAllowedIterations: options?.maxAllowedIterations ?? this._maxAllowedIterations
						})
						return { cryptoKey: derived.key, salt: derived.salt, kdf: 'PBKDF2', iter: iterations, hash, keyId: currentKeyId }
					}
				})
			}

			if (
				this._cachedKey &&
				this._cachedKeyId === currentKeyId &&
				this._cachedKdf?.toLowerCase() === 'pbkdf2' &&
				this._cachedIter === iterations &&
				this._cachedHash?.toLowerCase() === hash.toLowerCase()
			) {
				return { cryptoKey: this._cachedKey, salt: this._cachedSalt, kdf: this._cachedKdf, iter: this._cachedIter, hash: this._cachedHash, keyId: this._cachedKeyId }
			}

			const cached = getLruCacheEntry(this._keyringCache, currentKeyId)
			if (
				cached &&
				cached.kdf?.toLowerCase() === 'pbkdf2' &&
				cached.iter === iterations &&
				(!cached.hash || cached.hash.toLowerCase() === hash.toLowerCase())
			) {
				return cached
			}

			const salt = this._kdfOptions?.salt
			const inflightKey = `${currentKeyId}:pbkdf2:${iterations}:${hash.toLowerCase()}`
			const existingInflight = this._inflightKeyCache.get(inflightKey)
			if (existingInflight) {
				return await existingInflight
			}
			const derivePromise = (async () => {
				const derived = await CKeyManager.deriveKey(passphrase, {
					kdf: 'pbkdf2',
					salt,
					iterations,
					hash,
					maxAllowedIterations: options?.maxAllowedIterations ?? this._maxAllowedIterations
				})
				const res: IResolvedWebCryptoKey = { cryptoKey: derived.key, salt: derived.salt, kdf: 'PBKDF2', iter: iterations, hash, keyId: currentKeyId }
				setLruCacheEntry(this._keyringCache, currentKeyId, res)
				if (!keyProvider || keyProvider === this.defaultKey) {
					this._cachedKey = derived.key
					this._cachedSalt = derived.salt
					this._cachedKdf = 'PBKDF2'
					this._cachedIter = iterations
					this._cachedHash = hash
					this._cachedInfoKey = undefined
					this._cachedKeyId = currentKeyId
				}
				return res
			})()
			this._inflightKeyCache.set(inflightKey, derivePromise)
			try {
				return await derivePromise
			} finally {
				this._inflightKeyCache.delete(inflightKey)
			}
		}

		// 2. HKDF
		console.warn(
			'[CWebCryptoEncryptionProvider] ADVISORY: HKDF is designed for high-entropy input key material (IKM), ' +
			'not low-entropy human passphrases. Use "pbkdf2" for password-derived encryption.'
		)
		const info = options?.info || this._kdfOptions?.info
		const infoKey = info ? (typeof info === 'string' ? info : CKeyManager.toBase64(info)) : ''

		if (explicitSalt) {
			const saltKey = typeof explicitSalt === 'string' ? explicitSalt : CKeyManager.toBase64(explicitSalt)
			const compoundKey = `${currentKeyId}:hkdf:${hash.toLowerCase()}:${infoKey}:${saltKey}`
			return await resolveCachedSaltDerivation({
				cache: this._encryptSaltCache,
				compoundKey,
				useSlotBudget: false,
				deriveTask: async () => {
					const derived = await CKeyManager.deriveKey(passphrase, {
						kdf: 'hkdf',
						salt: explicitSalt,
						hash,
						info
					})
					return { cryptoKey: derived.key, salt: derived.salt, kdf: 'HKDF', hash, infoKey, keyId: currentKeyId }
				}
			})
		}

		if (
			this._cachedKey &&
			this._cachedKeyId === currentKeyId &&
			this._cachedKdf?.toLowerCase() === 'hkdf' &&
			this._cachedHash?.toLowerCase() === hash.toLowerCase() &&
			(this._cachedInfoKey || '') === infoKey
		) {
			return { cryptoKey: this._cachedKey, salt: this._cachedSalt, kdf: this._cachedKdf, hash: this._cachedHash, infoKey: this._cachedInfoKey, keyId: this._cachedKeyId }
		}

		const cached = getLruCacheEntry(this._keyringCache, currentKeyId)
		if (
			cached &&
			cached.kdf?.toLowerCase() === 'hkdf' &&
			(!cached.hash || cached.hash.toLowerCase() === hash.toLowerCase()) &&
			(cached.infoKey || '') === infoKey
		) {
			return cached
		}

		const salt = this._kdfOptions?.salt
		const derived = await CKeyManager.deriveKey(passphrase, {
			kdf: 'hkdf',
			salt,
			hash,
			info
		})
		const res: IResolvedWebCryptoKey = { cryptoKey: derived.key, salt: derived.salt, kdf: 'HKDF', hash, infoKey, keyId: currentKeyId }
		setLruCacheEntry(this._keyringCache, currentKeyId, res)
		if (!keyProvider || keyProvider === this.defaultKey) {
			this._cachedKey = derived.key
			this._cachedSalt = derived.salt
			this._cachedKdf = 'HKDF'
			this._cachedIter = undefined
			this._cachedHash = hash
			this._cachedInfoKey = infoKey
			this._cachedKeyId = currentKeyId
		}
		return res
	}

	static override isEncrypted(payload: unknown): boolean {
		if (!payload || typeof payload !== 'object') return false
		const env = payload as Record<string, unknown>
		return env.__encrypted === true && typeof env.ciphertext === 'string' && typeof env.iv === 'string'
	}

	override isEncrypted(payload: unknown): boolean {
		return CWebCryptoEncryptionProvider.isEncrypted(payload)
	}

	override async warmupKey(options?: IEncryptionContext): Promise<void> {
		const effectiveKdf = (options?.kdf || this._defaultKdf || 'pbkdf2').toLowerCase()
		const isOutboundWarmup = effectiveKdf !== 'none'
		const effectiveKeys = options?.keys || this.keys
		if (effectiveKeys && Object.keys(effectiveKeys).length > 0) {
			const promises = Object.entries(effectiveKeys).map(async ([kid, keyProv]) => {
				const res = await this.resolveCryptoKey(keyProv, undefined, undefined, { ...options, key: keyProv, kid }, undefined, isOutboundWarmup)
				const keyId = res.keyId ?? getSafeKeyIdentifier(await this.resolveRawKey(keyProv))
				if (isOutboundWarmup) {
					setLruCacheEntry(this._keyringCache, keyId, res)
					setLruCacheEntry(this._keyringCache, `kid:${kid}`, res)
				}
				return { kid, res, keyId }
			})
			const results = await Promise.all(promises)
			if (isOutboundWarmup) {
				const effectiveActiveKid = options?.activeKid || this.activeKid
				const primaryEntry = (effectiveActiveKid && results.find(r => r.kid === effectiveActiveKid)) || results[0]
				if (primaryEntry) {
					const primary = primaryEntry.res
					this._cachedKey = primary.cryptoKey
					this._cachedSalt = primary.salt
					this._cachedKdf = primary.kdf
					this._cachedIter = primary.iter
					this._cachedHash = primary.hash || options?.kdfHash || this._kdfOptions?.hash || 'SHA-256'
					this._cachedInfoKey = primary.infoKey
					this._cachedKeyId = options?.key
						? getSafeKeyIdentifier(await this.resolveRawKey(options.key))
						: primaryEntry.keyId
				}
			}
			return
		}

		const res = await this.resolveCryptoKey(options?.key, undefined, undefined, options, undefined, isOutboundWarmup)
		if (isOutboundWarmup) {
			this._cachedKey = res.cryptoKey
			this._cachedSalt = res.salt
			this._cachedKdf = res.kdf
			this._cachedIter = res.iter
			this._cachedHash = res.hash || options?.kdfHash || this._kdfOptions?.hash || 'SHA-256'
			this._cachedInfoKey = res.infoKey
			this._cachedKeyId = res.keyId ?? getSafeKeyIdentifier(await this.resolveRawKey(options?.key))
		}
	}

	protected override _assertSupportedEnvelopeAlgorithm(alg?: string): void {
		if (alg && alg !== 'AES-GCM') {
			throw new Error(`[CWebCryptoEncryptionProvider] Unsupported or mismatched algorithm: expected 'AES-GCM', got '${alg}'`)
		}
	}

	protected override async _resolveEncryptKeyMaterial(options?: IEncryptionContext): Promise<IResolvedWebCryptoKey> {
		return this.resolveCryptoKey(
			options?.key,
			options?.kdf,
			options?.kdfSalt,
			options,
			undefined,
			true
		)
	}

	protected override async _sealPayload(
		plaintextBytes: Uint8Array,
		keyMaterial: IResolvedWebCryptoKey,
		aadBytes: Uint8Array | undefined,
		options?: IEncryptionContext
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
			keyMaterial.cryptoKey,
			plaintextBytes as BufferSource
		)

		const kid = options?.kid || options?.keyId || this.activeKid || this._configuredKid

		return {
			__encrypted: true,
			ciphertext: CKeyManager.toBase64(ciphertextBuffer),
			iv: CKeyManager.toBase64(iv),
			alg: 'AES-GCM',
			...(keyMaterial.salt ? { salt: keyMaterial.salt } : {}),
			...(keyMaterial.kdf && keyMaterial.kdf !== 'none' && keyMaterial.kdf !== 'raw' && keyMaterial.kdf !== 'direct' ? { kdf: keyMaterial.kdf } : {}),
			...(keyMaterial.iter ? { iter: keyMaterial.iter } : {}),
			...(kid ? { kid } : {}),
			...(aadBytes ? { aad: true } : {})
		}
	}

	protected override async _resolveDecryptKeyMaterial(
		payload: IEncryptedPayload,
		options?: IEncryptionContext
	): Promise<CryptoKey> {
		const kdfFromEnvelope = payload.kdf ? (payload.kdf.toLowerCase() as 'pbkdf2' | 'hkdf' | 'none') : 'none'
		const saltFromEnvelope = payload.salt ? CKeyManager.fromBase64(payload.salt) : undefined
		const envelopeKey = this._resolveDecryptionKeyForEnvelope(payload, options)

		const { cryptoKey } = await this.resolveCryptoKey(
			envelopeKey !== undefined ? envelopeKey : options?.key,
			kdfFromEnvelope,
			saltFromEnvelope,
			options,
			payload.iter
		)
		return cryptoKey
	}

	protected override async _unsealPayload(
		payload: IEncryptedPayload,
		cryptoKey: CryptoKey,
		aadBytes: Uint8Array | undefined
	): Promise<ArrayBuffer> {
		const subtle = getSubtleCrypto()
		const iv = CKeyManager.fromBase64(payload.iv!)
		const ciphertextBytes = combineCiphertextAndTag(payload.ciphertext, payload.tag, 16, 'CWebCryptoEncryptionProvider')

		const decryptParams: AesGcmParams = {
			name: 'AES-GCM',
			iv: iv as BufferSource
		}
		if (aadBytes) {
			decryptParams.additionalData = aadBytes as BufferSource
		}

		return await subtle.decrypt(
			decryptParams,
			cryptoKey,
			ciphertextBytes as BufferSource
		)
	}

}

