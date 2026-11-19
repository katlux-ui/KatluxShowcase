import type {
	IEncryptedPayload,
	IEncryptionContext,
	TKeyProvider,
	IKeyPair,
	IProviderEncryptionOptions,
	IKDFOptions,
	TKdfStrategy,
	TKdfHash,
	TEncryptionAlgorithm
} from './types'
import { AEncryptionProvider } from './AEncryptionProvider'
import { CKeyManager } from './CKeyManager'
import {
	getSubtleCrypto,
	textEncoder,
	textDecoder,
	getSafeKeyIdentifier,
	DEFAULT_MAX_ALLOWED_ITERATIONS,
	attachSaltDerivationBudget,
	acquireSaltDerivationSlot
} from './cryptoUtils'

interface IResolvedWebCryptoKey {
	cryptoKey: CryptoKey
	salt?: string
	kdf?: string
	iter?: number
	keyId?: string
}

export interface ICWebCryptoOptions {
	kdf?: TKdfStrategy
	kdfIterations?: number
	kdfHash?: TKdfHash
	kdfSalt?: string | Uint8Array | ArrayBuffer
	info?: string | Uint8Array | ArrayBuffer
	kid?: string
	keyId?: string
	keys?: Record<string, TKeyProvider | IKeyPair>
	activeKid?: string
	allowedKids?: string[]
	allowedAlgorithms?: TEncryptionAlgorithm[]
	hmacKey?: TKeyProvider
	allowInsecureKdf?: boolean
	maxAllowedIterations?: number
	maxSaltDerivations?: number
}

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
export class CWebCryptoEncryptionProvider extends AEncryptionProvider {
	private _defaultKdf: TKdfStrategy = 'pbkdf2'
	private _allowInsecureKdf?: boolean
	private _maxAllowedIterations?: number
	private _cachedKey?: CryptoKey
	private _kdfOptions?: IKDFOptions
	private _cachedSalt?: string
	private _cachedKdf?: string
	private _cachedIter?: number
	private _cachedHash?: string
	private _cachedKeyId?: string
	private _configuredKid?: string
	private _decryptSaltCache: Map<string, Promise<IResolvedWebCryptoKey>> = new Map()
	private _keyringCache: Map<string, IResolvedWebCryptoKey> = new Map()
	private _inflightKeyCache: Map<string, Promise<IResolvedWebCryptoKey>> = new Map()

	override setDefaultKey(key: TKeyProvider): void {
		super.setDefaultKey(key)
		this._cachedKey = undefined
		this._cachedSalt = undefined
		this._cachedKdf = undefined
		this._cachedIter = undefined
		this._cachedHash = undefined
		this._cachedKeyId = undefined
		this._decryptSaltCache.clear()
		this._keyringCache.clear()
		this._inflightKeyCache.clear()
	}

	override clearKeys(): void {
		super.clearKeys()
		this._cachedKey = undefined
		this._cachedSalt = undefined
		this._cachedKdf = undefined
		this._cachedIter = undefined
		this._cachedHash = undefined
		this._cachedKeyId = undefined
		this._decryptSaltCache.clear()
		this._keyringCache.clear()
		this._inflightKeyCache.clear()
	}

	constructor(key?: TKeyProvider | IKeyPair, options?: ICWebCryptoOptions) {
		super(key, options)
		if (options) {
			if (options.kid || (options as any).keyId) {
				this._configuredKid = options.kid || (options as any).keyId
			}
			if (options.allowInsecureKdf !== undefined) {
				this._allowInsecureKdf = options.allowInsecureKdf
			}
			if (options.maxAllowedIterations !== undefined) {
				this._maxAllowedIterations = options.maxAllowedIterations
			}
			this._defaultKdf = options.kdf || 'pbkdf2'
			if (options.kdf && options.kdf !== 'none') {
				this._kdfOptions = {
					kdf: options.kdf,
					iterations: options.kdfIterations,
					hash: options.kdfHash,
					salt: options.kdfSalt,
					info: options.info
				}
			}
		}
	}

	private _assertKdfAllowed(kdf: string, isEncrypt: boolean, options?: IEncryptionContext): void {
		if (kdf !== 'pbkdf2' && kdf !== 'hkdf' && kdf !== 'none') {
			throw new Error(`[CWebCryptoEncryptionProvider] Unsupported KDF strategy: '${kdf}'. Expected 'pbkdf2', 'hkdf', or 'none'.`)
		}
		if (kdf === 'none') {
			if (isEncrypt) {
				throw new Error(`[CWebCryptoEncryptionProvider] ERR_INSECURE_KDF: Encryption with kdf: 'none' is disallowed.`)
			}
			const allowInsecure = Boolean(options?.allowInsecureKdf ?? this._allowInsecureKdf ?? this.allowInsecureKdf)
			if (!allowInsecure) {
				throw new Error(`[CWebCryptoEncryptionProvider] ERR_INSECURE_KDF: Decrypting legacy envelopes with kdf: 'none' (or missing kdf) requires allowInsecureKdf: true.`)
			}
		}
	}

	/**
	 * Derives or returns a CryptoKey for encryption/decryption based on KDF settings.
	 */
	private async resolveCryptoKey(
		keyProvider?: TKeyProvider | IKeyPair | any,
		kdfOverride?: 'none' | 'pbkdf2' | 'hkdf',
		saltOverride?: string | Uint8Array | ArrayBuffer,
		options?: IEncryptionContext,
		iterationsOverride?: number,
		isEncrypt: boolean = false
	): Promise<IResolvedWebCryptoKey> {
		if (saltOverride) {
			const rawKey = await this.resolveRawKey(keyProvider)
			const saltKey = typeof saltOverride === 'string' ? saltOverride : CKeyManager.toBase64(saltOverride)
			const keyId = getSafeKeyIdentifier(rawKey)
			const compoundKey = `${keyId}:${kdfOverride || ''}:${iterationsOverride || ''}:${options?.kdfHash || ''}:${saltKey}`

			let cached = this._decryptSaltCache.get(compoundKey)
			if (!cached) {
				const effectiveKdf = (kdfOverride || options?.kdf || this._defaultKdf || 'pbkdf2').toLowerCase()
				const deriveTask = () => this._resolveCryptoKeyInternal(rawKey, kdfOverride, saltOverride, options, iterationsOverride, isEncrypt)
				const derivedPromise = (typeof rawKey === 'string' && effectiveKdf === 'pbkdf2')
					? acquireSaltDerivationSlot(options, compoundKey, deriveTask)
					: deriveTask()

				cached = derivedPromise.catch(err => {
					this._decryptSaltCache.delete(compoundKey)
					throw err
				})
				if (this._decryptSaltCache.size >= 100) {
					const oldest = this._decryptSaltCache.keys().next().value
					if (oldest !== undefined) this._decryptSaltCache.delete(oldest)
				}
				this._decryptSaltCache.set(compoundKey, cached)
			} else {
				if (typeof rawKey === 'string') {
					const kdf = (kdfOverride || options?.kdf || this._defaultKdf || 'pbkdf2').toLowerCase()
					this._assertKdfAllowed(kdf, isEncrypt, options)
					if (kdf === 'none') {
						console.warn(
							'[CWebCryptoEncryptionProvider] WARNING: Decrypting a legacy envelope with no KDF ' +
							'(raw SHA-256 key derivation). This is cryptographically weak. Migrate to pbkdf2 or hkdf.'
						)
					}
				}
				this._decryptSaltCache.delete(compoundKey)
				this._decryptSaltCache.set(compoundKey, cached)
			}
			return await cached
		}

		return await this._resolveCryptoKeyInternal(keyProvider, kdfOverride, saltOverride, options, iterationsOverride, isEncrypt)
	}

	private async _resolveCryptoKeyInternal(
		keyProvider?: TKeyProvider | IKeyPair | any,
		kdfOverride?: 'none' | 'pbkdf2' | 'hkdf',
		saltOverride?: string | Uint8Array | ArrayBuffer,
		options?: IEncryptionContext,
		iterationsOverride?: number,
		isEncrypt: boolean = false
	): Promise<IResolvedWebCryptoKey> {
		const rawKey = await this.resolveRawKey(keyProvider)
		const currentKeyId = getSafeKeyIdentifier(rawKey)

		// Direct CryptoKey provided
		if (typeof rawKey !== 'string' && (rawKey as CryptoKey).algorithm) {
			const res: IResolvedWebCryptoKey = { cryptoKey: rawKey as CryptoKey, kdf: 'direct', keyId: currentKeyId }
			this._keyringCache.set(currentKeyId, res)
			if (!keyProvider || keyProvider === this.defaultKey) {
				this._cachedKey = rawKey as CryptoKey
				this._cachedKdf = 'direct'
				this._cachedKeyId = currentKeyId
			}
			return res
		}

		if (rawKey instanceof Uint8Array || rawKey instanceof ArrayBuffer) {
			const cached = this._keyringCache.get(currentKeyId)
			if (cached) {
				return cached
			}
			if (!keyProvider && this._cachedKey && this._cachedKdf === 'raw') {
				return { cryptoKey: this._cachedKey, kdf: 'raw', keyId: this._cachedKeyId }
			}
			if (rawKey.byteLength !== 32) {
				throw new Error(
					`[CWebCryptoEncryptionProvider] Binary key for AES-GCM-256 must be exactly 32 bytes (256 bits). Received ${rawKey.byteLength} bytes.`
				)
			}
			const subtle = getSubtleCrypto()
			const cryptoKey = await subtle.importKey(
				'raw',
				rawKey as BufferSource,
				{ name: 'AES-GCM' },
				false,
				['encrypt', 'decrypt']
			)
			const res: IResolvedWebCryptoKey = { cryptoKey, kdf: 'raw', keyId: currentKeyId }
			this._keyringCache.set(currentKeyId, res)
			if (!keyProvider || keyProvider === this.defaultKey) {
				this._cachedKey = cryptoKey
				this._cachedKdf = 'raw'
				this._cachedKeyId = currentKeyId
			}
			return res
		}

		const passphrase = rawKey as string
		const kdf = (kdfOverride || options?.kdf || this._defaultKdf || 'pbkdf2').toLowerCase() as 'none' | 'pbkdf2' | 'hkdf'
		this._assertKdfAllowed(kdf, isEncrypt, options)
		if (kdf === 'none') {
			console.warn(
				'[CWebCryptoEncryptionProvider] WARNING: Decrypting a legacy envelope with no KDF ' +
				'(raw SHA-256 key derivation). This is cryptographically weak. Migrate to pbkdf2 or hkdf.'
			)
		}

		// Fast path: reuse pre-warmed / cached key if parameters match
		const targetIter = iterationsOverride || options?.kdfIterations
		const targetHash = options?.kdfHash
		const normalizedSalt = saltOverride
			? (typeof saltOverride === 'string' ? saltOverride : CKeyManager.toBase64(saltOverride))
			: undefined
		const matchesIter = !targetIter || (this._cachedIter !== undefined && targetIter === this._cachedIter)
		const matchesHash = !targetHash || (this._cachedHash !== undefined && targetHash.toLowerCase() === this._cachedHash.toLowerCase())
		const matchesKdf = this._cachedKdf !== undefined && kdf === this._cachedKdf.toLowerCase()
		const matchesSalt = !normalizedSalt || (this._cachedSalt !== undefined && normalizedSalt === this._cachedSalt)

		if (this._cachedKey && matchesSalt && !options?.kdfSalt && matchesKdf && matchesIter && matchesHash) {
			if (this._cachedKeyId === currentKeyId) {
				return { cryptoKey: this._cachedKey, salt: this._cachedSalt, kdf: this._cachedKdf, iter: this._cachedIter, keyId: this._cachedKeyId }
			}
		}

		// Check multi-key keyring cache if no options.kdfSalt and saltOverride is absent or matches cached salt
		if (!options?.kdfSalt) {
			const cached = this._keyringCache.get(currentKeyId)
			if (cached) {
				const cMatchesKdf = !cached.kdf || cached.kdf.toLowerCase() === kdf
				const cMatchesIter = !targetIter || cached.iter === targetIter
				const cMatchesSalt = !normalizedSalt || (cached.salt !== undefined && normalizedSalt === cached.salt)
				if (cMatchesKdf && cMatchesIter && cMatchesSalt) {
					return cached
				}
			}
		}

		// 1. PBKDF2
		if (kdf === 'pbkdf2') {
			const salt = saltOverride || options?.kdfSalt || this._kdfOptions?.salt
			const rawIterations = iterationsOverride || options?.kdfIterations || this._kdfOptions?.iterations || 310_000
			const maxAllowed = options?.maxAllowedIterations ?? this._maxAllowedIterations ?? DEFAULT_MAX_ALLOWED_ITERATIONS
			if (rawIterations > maxAllowed) {
				throw new Error(`[CWebCryptoEncryptionProvider] ERR_EXCESSIVE_KDF_ITERATIONS: PBKDF2 iterations (${rawIterations}) exceed maximum allowed ceiling of ${maxAllowed}.`)
			}
			const iterations = Math.min(Math.max(rawIterations, 1000), maxAllowed)
			const hash = options?.kdfHash || this._kdfOptions?.hash || 'SHA-256'
			const canDedupeInflight = !saltOverride && !options?.kdfSalt
			const inflightKey = canDedupeInflight ? `${currentKeyId}:pbkdf2:${iterations}:${hash}` : ''
			if (canDedupeInflight) {
				const existingInflight = this._inflightKeyCache.get(inflightKey)
				if (existingInflight) {
					return await existingInflight
				}
			}
			const derivePromise = (async () => {
				const derived = await CKeyManager.deriveKey(passphrase, {
					kdf: 'pbkdf2',
					salt,
					iterations,
					hash
				})
				const res: IResolvedWebCryptoKey = { cryptoKey: derived.key, salt: derived.salt, kdf: 'PBKDF2', iter: iterations, keyId: currentKeyId }
				if (canDedupeInflight) {
					this._keyringCache.set(currentKeyId, res)
					if (!keyProvider || keyProvider === this.defaultKey) {
						this._cachedKey = derived.key
						this._cachedSalt = derived.salt
						this._cachedKdf = 'PBKDF2'
						this._cachedIter = iterations
						this._cachedHash = hash
						this._cachedKeyId = currentKeyId
					}
				}
				return res
			})()
			if (canDedupeInflight) {
				this._inflightKeyCache.set(inflightKey, derivePromise)
				try {
					return await derivePromise
				} finally {
					this._inflightKeyCache.delete(inflightKey)
				}
			}
			return await derivePromise
		}

		// 2. HKDF
		if (kdf === 'hkdf') {
			if (typeof rawKey === 'string') {
				console.warn(
					'[CWebCryptoEncryptionProvider] ADVISORY: HKDF is designed for high-entropy input key material (IKM), ' +
					'not low-entropy human passphrases. Use "pbkdf2" for password-derived encryption.'
				)
			}
			const salt = saltOverride || options?.kdfSalt || this._kdfOptions?.salt
			const hash = options?.kdfHash || this._kdfOptions?.hash || 'SHA-256'
			const info = options?.info || this._kdfOptions?.info
			const derived = await CKeyManager.deriveKey(passphrase, {
				kdf: 'hkdf',
				salt,
				hash,
				info
			})
			const res: IResolvedWebCryptoKey = { cryptoKey: derived.key, salt: derived.salt, kdf: 'HKDF', keyId: currentKeyId }
			if (!saltOverride && !options?.kdfSalt) {
				this._keyringCache.set(currentKeyId, res)
				if (!keyProvider || keyProvider === this.defaultKey) {
					this._cachedKey = derived.key
					this._cachedSalt = derived.salt
					this._cachedKdf = 'HKDF'
					this._cachedHash = hash
					this._cachedKeyId = currentKeyId
				}
			}
			return res
		}

		// 3. Fallback: SHA-256 digest directly (Decryption-only legacy path with allowInsecureKdf: true)
		if ((!keyProvider || keyProvider === this.defaultKey) && this._cachedKey && this._cachedKdf === 'none' && this._cachedKeyId === currentKeyId) {
			return { cryptoKey: this._cachedKey, kdf: 'none' }
		}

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
		this._keyringCache.set(currentKeyId, res)
		if (!keyProvider || keyProvider === this.defaultKey) {
			this._cachedKey = cryptoKey
			this._cachedKdf = 'none'
			this._cachedKeyId = currentKeyId
		}

		return res
	}

	static override isEncrypted(payload: any): boolean {
		if (!payload || typeof payload !== 'object') return false
		return payload.__encrypted === true && typeof payload.ciphertext === 'string' && typeof payload.iv === 'string'
	}

	override isEncrypted(payload: any): boolean {
		return CWebCryptoEncryptionProvider.isEncrypted(payload)
	}

	override async warmupKey(options?: IEncryptionContext): Promise<void> {
		const effectiveKeys = options?.keys || this.keys
		if (effectiveKeys && Object.keys(effectiveKeys).length > 0) {
			const promises = Object.entries(effectiveKeys).map(async ([kid, keyProv]) => {
				const res = await this.resolveCryptoKey(keyProv, undefined, undefined, { ...options, key: keyProv, kid })
				const keyId = res.keyId ?? getSafeKeyIdentifier(await this.resolveRawKey(keyProv))
				this._keyringCache.set(keyId, res)
				this._keyringCache.set(`kid:${kid}`, res)
				return { kid, res, keyId }
			})
			const results = await Promise.all(promises)
			const effectiveActiveKid = options?.activeKid || this.activeKid
			const primaryEntry = (effectiveActiveKid && results.find(r => r.kid === effectiveActiveKid)) || results[0]
			if (primaryEntry) {
				const primary = primaryEntry.res
				this._cachedKey = primary.cryptoKey
				this._cachedSalt = primary.salt
				this._cachedKdf = primary.kdf
				this._cachedIter = primary.iter
				this._cachedHash = options?.kdfHash || this._kdfOptions?.hash || 'SHA-256'
				this._cachedKeyId = options?.key
					? getSafeKeyIdentifier(await this.resolveRawKey(options.key))
					: primaryEntry.keyId
			}
			return
		}

		const res = await this.resolveCryptoKey(options?.key, undefined, undefined, options)
		this._cachedKey = res.cryptoKey
		this._cachedSalt = res.salt
		this._cachedKdf = res.kdf
		this._cachedIter = res.iter
		this._cachedHash = options?.kdfHash || this._kdfOptions?.hash || 'SHA-256'
		this._cachedKeyId = res.keyId ?? getSafeKeyIdentifier(await this.resolveRawKey(options?.key))
	}

	/**
	 * Encrypts a single value into an AES-GCM envelope.
	 */
	async encryptValue(data: any, options?: IEncryptionContext): Promise<IEncryptedPayload> {
		const { cryptoKey, salt, kdf, iter } = await this.resolveCryptoKey(
			options?.key,
			options?.kdf as any,
			options?.kdfSalt,
			options,
			undefined,
			true
		)
		const subtle = getSubtleCrypto()
		const jsonString = JSON.stringify(data)
		const iv = CKeyManager.randomBytes(12)

		const encryptParams: AesGcmParams = {
			name: 'AES-GCM',
			iv: iv as BufferSource
		}
		const aad = this._resolveEffectiveAad(options, false)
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
			cryptoKey,
			textEncoder.encode(jsonString)
		)

		const kid = options?.kid || options?.keyId || this.activeKid || this._configuredKid

		return {
			__encrypted: true,
			ciphertext: CKeyManager.toBase64(ciphertextBuffer),
			iv: CKeyManager.toBase64(iv),
			alg: 'AES-GCM',
			...(salt ? { salt } : {}),
			...(kdf && kdf !== 'none' && kdf !== 'raw' && kdf !== 'direct' ? { kdf } : {}),
			...(iter ? { iter } : {}),
			...(kid ? { kid } : {}),
			...(hasAad ? { aad: true } : {})
		}
	}

	/**
	 * Decrypts a single AES-GCM envelope back into its plaintext.
	 */
	async decryptValue(payload: IEncryptedPayload, options?: IEncryptionContext): Promise<any> {
		options = attachSaltDerivationBudget(options, this.maxSaltDerivations)
		const metaErr = this._validateEnvelopeMetadata(payload, options)
		if (metaErr) throw metaErr

		if (payload.alg && payload.alg !== 'AES-GCM') {
			throw new Error(`[CWebCryptoEncryptionProvider] Unsupported or mismatched algorithm: expected 'AES-GCM', got '${payload.alg}'`)
		}

		const maxAllowed = options?.maxAllowedIterations ?? this._maxAllowedIterations ?? DEFAULT_MAX_ALLOWED_ITERATIONS
		if (typeof payload.iter === 'number' && payload.iter > maxAllowed) {
			throw new Error(`[CWebCryptoEncryptionProvider] ERR_EXCESSIVE_KDF_ITERATIONS: PBKDF2 iterations (${payload.iter}) exceed maximum allowed ceiling of ${maxAllowed}.`)
		}

		const kdfFromEnvelope = payload.kdf ? (payload.kdf.toLowerCase() as 'pbkdf2' | 'hkdf' | 'none') : 'none'
		const saltFromEnvelope = payload.salt ? CKeyManager.fromBase64(payload.salt) : undefined
		const iterFromEnvelope = payload.iter
		const envelopeKey = this._resolveDecryptionKeyForEnvelope(payload, options)

		const { cryptoKey } = await this.resolveCryptoKey(
			envelopeKey !== undefined ? envelopeKey : options?.key,
			kdfFromEnvelope,
			saltFromEnvelope,
			options,
			iterFromEnvelope
		)

		const subtle = getSubtleCrypto()

		try {
			const iv = CKeyManager.fromBase64(payload.iv!)
			let ciphertextBytes = CKeyManager.fromBase64(payload.ciphertext)
			if (payload.tag) {
				const tagBytes = CKeyManager.fromBase64(payload.tag)
				if (tagBytes.length !== 16) {
					throw new Error('[CWebCryptoEncryptionProvider] Authentication tag must be exactly 16 bytes for AES-256-GCM')
				}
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
					throw new Error('[CWebCryptoEncryptionProvider] ERR_STRICT_AAD_VIOLATION: Envelope explicitly specifies aad=false but AAD is required under strict mode.')
				}
				if (!aad) {
					throw new Error('[CWebCryptoEncryptionProvider] ERR_STRICT_AAD_VIOLATION: Expected Authenticated Additional Data (AAD) is missing under strict mode.')
				}
			}

			if (payload.aad === true && !aad) {
				const prefix = options?.strict ? '[CWebCryptoEncryptionProvider] ERR_STRICT_AAD_VIOLATION:' : '[CWebCryptoEncryptionProvider]'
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
					cryptoKey,
					ciphertextBytes as BufferSource
				)
			} catch (firstErr: any) {
				// Backwards-compatible fallback for legacy unbound envelopes lacking request context AAD
				if (!payload.aad && hasAad && !options?.strict) {
					try {
						const fallbackParams: AesGcmParams = {
							name: 'AES-GCM',
							iv: iv as BufferSource
						}
						decryptedBuffer = await subtle.decrypt(
							fallbackParams,
							cryptoKey,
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
				throw new SyntaxError('[CWebCryptoEncryptionProvider] Decryption failed: Malformed JSON payload.')
			}
			const decryptError = new Error(`[CWebCryptoEncryptionProvider] Decryption failed: ${err?.message || 'Authentication tag mismatch or corrupted ciphertext'}`)
			if (err?.name) {
				decryptError.name = err.name
			}
			; (decryptError as any).cause = err
			throw decryptError
		}
	}

}

