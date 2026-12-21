import type {
	ICWebCryptoAESCBCOptions,
	IDerivedCBCKeys,
	TCbcKeyProvider,
	IEncryptedPayload,
	IEncryptionContext,
	TKeyProvider,
	IKeyPair,
	IKDFOptions,
	TKdfStrategy
} from './types'
import { AEncryptionProvider } from './AEncryptionProvider'
import { CKeyManager } from './CKeyManager'
import { resolveAadScheme } from './encryptionHelpers'
import {
	getSubtleCrypto,
	resolveInfoBytes,
	textEncoder,
	getSafeKeyIdentifier,
	getLruCacheEntry,
	setLruCacheEntry,
	assertValidKdfSalt,
	resolveAndValidatePbkdf2Iterations,
	resolveCachedSaltDerivation,
	isCryptoKeyLike,
	isCbcCryptoKeyPair,
	isBinaryKeyMaterial,
	toKeyUint8Array
} from './cryptoUtils'

/**
 * Authenticated AES-CBC-256 provider with Encrypt-then-MAC (HMAC-SHA-256).
 *
 * AES-CBC provides confidentiality but no integrity protection by itself.
 * This provider implements Encrypt-then-MAC: an HMAC-SHA-256 tag is computed
 * over canonically length-framed (domain/version, algorithm, IV, ciphertext,
 * AAD presence + bytes) and stored in the envelope's `tag` field.
 * Upon decryption, the HMAC is strictly verified before CBC decryption to mitigate
 * padding oracle, AAD framing ambiguity, and bit-flipping attacks.
 */
export class CWebCryptoAESCBCProvider extends AEncryptionProvider<IDerivedCBCKeys, IDerivedCBCKeys, IEncryptedPayload & { iv: string; tag: string }> {
	private static readonly _MAC_DOMAIN = textEncoder.encode('katlux:cbc-hmac:v1')
	private static readonly _DEFAULT_MAC_ALG = 'AES-CBC-256+HMAC-SHA-256'

	/**
	 * Builds a canonically length-framed HMAC input over:
	 *   uint32be(domain.length)     || domain     ||
	 *   uint32be(alg.length)        || alg        ||
	 *   uint32be(iv.length)         || iv         ||
	 *   uint32be(ciphertext.length) || ciphertext ||
	 *   uint8(hasAad ? 1 : 0)       || uint32be(aadLen) || aadBytes
	 *
	 * Every variable-length component is strictly length-prefixed and AAD presence is
	 * explicitly tagged (0x00 vs 0x01), eliminating framing ambiguity between
	 * (iv, ciphertext, aad) and (iv, ciphertext || suffix, undefined).
	 */
	static buildMacPayload(
		iv: Uint8Array,
		ciphertext: Uint8Array,
		aadBytes?: Uint8Array,
		alg: string = CWebCryptoAESCBCProvider._DEFAULT_MAC_ALG
	): Uint8Array<ArrayBuffer> {
		const domain = CWebCryptoAESCBCProvider._MAC_DOMAIN
		const algBytes = textEncoder.encode(alg)
		const hasAad = aadBytes !== undefined
		const aadLength = hasAad ? aadBytes.byteLength : 0
		const totalLength =
			4 + domain.byteLength +
			4 + algBytes.byteLength +
			4 + iv.byteLength +
			4 + ciphertext.byteLength +
			1 + 4 + aadLength

		const macPayload = new Uint8Array(totalLength)
		const view = new DataView(macPayload.buffer, macPayload.byteOffset, macPayload.byteLength)

		let offset = 0
		view.setUint32(offset, domain.byteLength, false)
		offset += 4
		macPayload.set(domain, offset)
		offset += domain.byteLength

		view.setUint32(offset, algBytes.byteLength, false)
		offset += 4
		macPayload.set(algBytes, offset)
		offset += algBytes.byteLength

		view.setUint32(offset, iv.byteLength, false)
		offset += 4
		macPayload.set(iv, offset)
		offset += iv.byteLength

		view.setUint32(offset, ciphertext.byteLength, false)
		offset += 4
		macPayload.set(ciphertext, offset)
		offset += ciphertext.byteLength

		macPayload[offset] = hasAad ? 1 : 0
		offset += 1
		view.setUint32(offset, aadLength, false)
		offset += 4
		if (hasAad && aadLength > 0) {
			macPayload.set(aadBytes, offset)
		}

		return macPayload
	}
	private _defaultKdf: TKdfStrategy = 'pbkdf2'
	private _maxAllowedIterations?: number
	private _cachedEncKey?: CryptoKey

	protected override _getActiveDecryptionKey(): TKeyProvider | IKeyPair | undefined {
		return this._cachedEncKey
	}
	private _cachedMacKey?: CryptoKey
	private _cachedSalt?: string
	private _cachedKdf?: string
	private _cachedIter?: number
	private _cachedHash?: string
	private _cachedInfoKey?: string
	private _cachedKeyId?: string
	private _kdfOptions?: IKDFOptions
	private _decryptSaltCache: Map<string, Promise<IDerivedCBCKeys>> = new Map()
	private _decryptKeyCache: Map<string, IDerivedCBCKeys> = new Map()
	private _encryptSaltCache: Map<string, Promise<IDerivedCBCKeys>> = new Map()
	private _inflightKeyCache: Map<string, Promise<IDerivedCBCKeys>> = new Map()

	/** Static options-object constructor for `CWebCryptoAESCBCProvider`. */
	static create(options: ICWebCryptoAESCBCOptions & { key?: TCbcKeyProvider } = {}): CWebCryptoAESCBCProvider {
		const { key, ...rest } = options
		return new CWebCryptoAESCBCProvider(key, rest)
	}

	protected override _allowsCbcKeyPair(): boolean {
		return true
	}

	constructor(key?: TCbcKeyProvider, options?: ICWebCryptoAESCBCOptions) {
		super(key, options)
		this.defaultAllowedAlgorithms = ['AES-CBC-256+HMAC-SHA-256', 'AES-CBC']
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

	private _clearCaches(): void {
		this._cachedEncKey = undefined
		this._cachedMacKey = undefined
		this._cachedSalt = undefined
		this._cachedKdf = undefined
		this._cachedIter = undefined
		this._cachedHash = undefined
		this._cachedInfoKey = undefined
		this._cachedKeyId = undefined
		this._decryptSaltCache.clear()
		this._decryptKeyCache.clear()
		this._encryptSaltCache.clear()
		this._inflightKeyCache.clear()
	}

	override setDefaultKey(key: TCbcKeyProvider | IKeyPair): void {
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

	override async warmupKey(options?: IEncryptionContext): Promise<void> {
		const effectiveKdf = (options?.kdf || this._defaultKdf || 'pbkdf2').toLowerCase()
		const isOutboundWarmup = effectiveKdf !== 'none'
		const res = await this.resolveCBCKeys(options?.key, undefined, undefined, options, undefined, isOutboundWarmup)
		if (isOutboundWarmup) {
			this._cachedEncKey = res.encKey
			this._cachedMacKey = res.macKey
			this._cachedSalt = res.salt
			this._cachedKdf = res.kdf
			this._cachedIter = res.iter
			this._cachedHash = options?.kdfHash || this._kdfOptions?.hash || 'SHA-512'
			const info = options?.info || this._kdfOptions?.info
			this._cachedInfoKey = info ? (typeof info === 'string' ? info : CKeyManager.toBase64(info)) : ''
			this._cachedKeyId = res.keyId ?? getSafeKeyIdentifier(await this.resolveRawKey(options?.key))
		}
	}

	/**
	 * Derives 64 bytes (512 bits) of key material:
	 * - Bytes 0..31 (256 bits) for AES-CBC encryption key
	 * - Bytes 32..63 (256 bits) for HMAC-SHA-256 authentication key
	 * Strictly isolates outbound encryption caches from inbound decryption caches.
	 */
	private async resolveCBCKeys(
		keyProvider?: TCbcKeyProvider | IKeyPair,
		kdfOverride?: 'none' | 'pbkdf2' | 'hkdf',
		saltOverride?: string | Uint8Array | ArrayBuffer,
		options?: IEncryptionContext,
		iterationsOverride?: number,
		isEncrypt: boolean = false
	): Promise<IDerivedCBCKeys> {
		if (!isEncrypt) {
			return await this._resolveDecryptCBCKeys(keyProvider, kdfOverride, saltOverride, options, iterationsOverride)
		}
		return await this._resolveEncryptCBCKeys(keyProvider, kdfOverride, saltOverride, options, iterationsOverride)
	}

	private async _importNonPassphraseCBCKeys(rawKey: unknown, currentKeyId: string): Promise<IDerivedCBCKeys | null> {
		const subtle = getSubtleCrypto()

		// Pre-derived key pair handling: { encKey, macKey } (supports non-extractable CryptoKeys)
		if (isCbcCryptoKeyPair(rawKey)) {
			const { encKey, macKey } = rawKey
			return { encKey, macKey, kdf: 'direct-pair', keyId: currentKeyId }
		}

		// Direct CryptoKey handling: derive companion keys via HKDF with domain separation
		if (isCryptoKeyLike(rawKey)) {
			const cryptoKey = rawKey
			let rawBits: ArrayBuffer
			try {
				rawBits = await subtle.exportKey('raw', cryptoKey)
			} catch {
				throw new Error('[CWebCryptoAESCBCProvider] Direct CryptoKey must be extractable (extractable: true) to derive companion HMAC key.')
			}
			let hkdfBase: CryptoKey
			try {
				hkdfBase = await subtle.importKey('raw', rawBits, 'HKDF', false, ['deriveKey'])
			} finally {
				new Uint8Array(rawBits).fill(0)
			}
			const encKey = await subtle.deriveKey(
				{ name: 'HKDF', salt: new Uint8Array(0), info: textEncoder.encode('katlux-cbc-enc'), hash: 'SHA-256' },
				hkdfBase,
				{ name: 'AES-CBC', length: 256 },
				false,
				['encrypt', 'decrypt']
			)
			const macKey = await subtle.deriveKey(
				{ name: 'HKDF', salt: new Uint8Array(0), info: textEncoder.encode('katlux-cbc-mac'), hash: 'SHA-256' },
				hkdfBase,
				{ name: 'HMAC', hash: 'SHA-256' },
				false,
				['sign', 'verify']
			)
			return { encKey, macKey, kdf: 'hkdf-direct', keyId: currentKeyId }
		}

		// Raw binary key handling (Uint8Array or ArrayBuffer)
		if (isBinaryKeyMaterial(rawKey)) {
			const rawBytes = toKeyUint8Array(rawKey)
			if (rawBytes.length === 64) {
				const encKeyBytes = rawBytes.slice(0, 32)
				const macKeyBytes = rawBytes.slice(32, 64)
				let encKey: CryptoKey
				let macKey: CryptoKey
				try {
					encKey = await subtle.importKey(
						'raw',
						encKeyBytes,
						{ name: 'AES-CBC' },
						false,
						['encrypt', 'decrypt']
					)
					macKey = await subtle.importKey(
						'raw',
						macKeyBytes,
						{ name: 'HMAC', hash: 'SHA-256' },
						false,
						['sign', 'verify']
					)
				} finally {
					encKeyBytes.fill(0)
					macKeyBytes.fill(0)
				}
				return { encKey, macKey, kdf: 'raw', keyId: currentKeyId }
			}

			if (rawBytes.length === 32) {
				const rawBytesCopy = rawBytes.slice()
				let encKey: CryptoKey
				let macKey: CryptoKey
				try {
					const hkdfBase = await subtle.importKey('raw', rawBytesCopy as BufferSource, 'HKDF', false, ['deriveKey'])
					encKey = await subtle.deriveKey(
						{ name: 'HKDF', salt: new Uint8Array(0), info: textEncoder.encode('katlux-cbc-enc'), hash: 'SHA-256' },
						hkdfBase,
						{ name: 'AES-CBC', length: 256 },
						false,
						['encrypt', 'decrypt']
					)
					macKey = await subtle.deriveKey(
						{ name: 'HKDF', salt: new Uint8Array(0), info: textEncoder.encode('katlux-cbc-mac'), hash: 'SHA-256' },
						hkdfBase,
						{ name: 'HMAC', hash: 'SHA-256' },
						false,
						['sign', 'verify']
					)
				} finally {
					rawBytesCopy.fill(0)
				}
				return { encKey, macKey, kdf: 'raw', keyId: currentKeyId }
			}

			throw new Error(
				`[CWebCryptoAESCBCProvider] AES-CBC requires a 32-byte or 64-byte key. Received a binary key of ${rawBytes.length} bytes. Provide exactly 32 bytes (for HKDF companion key derivation) or 64 bytes (split AES/HMAC), or a string passphrase.`
			)
		}

		return null
	}

	private async _derivePassphraseCBCKeys(params: {
		passphrase: string
		currentKeyId: string
		kdf: 'none' | 'pbkdf2' | 'hkdf'
		saltSource?: string | Uint8Array | ArrayBuffer
		iterations?: number
		hash: string
		info?: string | Uint8Array | ArrayBuffer
	}): Promise<IDerivedCBCKeys> {
		const { passphrase, currentKeyId, kdf, saltSource, iterations, hash, info } = params
		const subtle = getSubtleCrypto()
		const passphraseBytes: BufferSource = textEncoder.encode(passphrase)

		if (kdf === 'hkdf') {
			console.warn(
				'[CWebCryptoAESCBCProvider] ADVISORY: HKDF is designed for high-entropy input key material (IKM), ' +
				'not low-entropy human passphrases. Use "pbkdf2" for password-derived encryption.'
			)
		}

		let raw512: ArrayBuffer
		let saltStr: string | undefined
		let kdfType: string | undefined
		let iterNum: number | undefined

		try {
			if (kdf === 'pbkdf2') {
				const saltBytes = CKeyManager.resolveSalt(saltSource)
				saltStr = CKeyManager.toBase64(saltBytes)
				kdfType = 'PBKDF2'
				iterNum = iterations!

				const baseKey = await subtle.importKey(
					'raw',
					passphraseBytes,
					'PBKDF2',
					false,
					['deriveBits']
				)
				raw512 = await subtle.deriveBits(
					{
						name: 'PBKDF2',
						salt: saltBytes as BufferSource,
						iterations: iterNum,
						hash
					},
					baseKey,
					512
				)
			} else if (kdf === 'hkdf') {
				const saltBytes = CKeyManager.resolveSalt(saltSource)
				saltStr = CKeyManager.toBase64(saltBytes)
				kdfType = 'HKDF'

				const baseKey = await subtle.importKey(
					'raw',
					passphraseBytes,
					'HKDF',
					false,
					['deriveBits']
				)
				raw512 = await subtle.deriveBits(
					{
						name: 'HKDF',
						salt: saltBytes as BufferSource,
						info: resolveInfoBytes(info, 'katlux-aescbc-hmac-key') as BufferSource,
						hash
					},
					baseKey,
					512
				)
			} else {
				// 'none': SHA-512 digest gives 512 bits directly
				raw512 = await subtle.digest('SHA-512', passphraseBytes)
			}
		} finally {
			(passphraseBytes as Uint8Array).fill(0)
		}

		const bytes = new Uint8Array(raw512)
		const encKeyBytes = bytes.slice(0, 32)
		const macKeyBytes = bytes.slice(32, 64)

		let encKey: CryptoKey
		let macKey: CryptoKey
		try {
			encKey = await subtle.importKey(
				'raw',
				encKeyBytes,
				{ name: 'AES-CBC' },
				false,
				['encrypt', 'decrypt']
			)

			macKey = await subtle.importKey(
				'raw',
				macKeyBytes,
				{ name: 'HMAC', hash: 'SHA-256' },
				false,
				['sign', 'verify']
			)
		} finally {
			bytes.fill(0)
			encKeyBytes.fill(0)
			macKeyBytes.fill(0)
			new Uint8Array(raw512).fill(0)
		}

		return {
			encKey,
			macKey,
			salt: saltStr,
			kdf: kdfType,
			iter: iterNum,
			keyId: currentKeyId
		}
	}

	private async _resolveDecryptCBCKeys(
		keyProvider?: TCbcKeyProvider | IKeyPair,
		kdfOverride?: 'none' | 'pbkdf2' | 'hkdf',
		saltOverride?: string | Uint8Array | ArrayBuffer,
		options?: IEncryptionContext,
		iterationsOverride?: number
	): Promise<IDerivedCBCKeys> {
		const rawKey = await this.resolveRawKey(keyProvider)
		const currentKeyId = getSafeKeyIdentifier(rawKey)

		if (typeof rawKey !== 'string') {
			const cacheKey = `nonpass:${currentKeyId}`
			const cached = getLruCacheEntry(this._decryptKeyCache, cacheKey)
			if (cached) return cached
			const imported = await this._importNonPassphraseCBCKeys(rawKey, currentKeyId)
			if (imported) {
				setLruCacheEntry(this._decryptKeyCache, cacheKey, imported)
				return imported
			}
		}

		const kdf = (kdfOverride || options?.kdf || this._defaultKdf || 'pbkdf2').toLowerCase() as 'none' | 'pbkdf2' | 'hkdf'
		this._assertKdfAllowed(kdf, false, options)

		const hash = options?.kdfHash || this._kdfOptions?.hash || 'SHA-512'

		if (kdf === 'pbkdf2') {
			assertValidKdfSalt(kdf, saltOverride, '[CWebCryptoAESCBCProvider]')
			const iterations = resolveAndValidatePbkdf2Iterations({
				iterationsOverride,
				optionsIterations: options?.kdfIterations,
				defaultIterations: this._kdfOptions?.iterations,
				optionsMaxAllowed: options?.maxAllowedIterations,
				providerMaxAllowed: this._maxAllowedIterations,
				context: '[CWebCryptoAESCBCProvider]'
			})
			const saltKey = typeof saltOverride === 'string' ? saltOverride : CKeyManager.toBase64(saltOverride!)
			const compoundKey = `${currentKeyId}:pbkdf2:${iterations}:${hash.toLowerCase()}:${saltKey}`

			return await resolveCachedSaltDerivation({
				cache: this._decryptSaltCache,
				compoundKey,
				useSlotBudget: true,
				options,
				deriveTask: () => this._derivePassphraseCBCKeys({
					passphrase: rawKey as string,
					currentKeyId,
					kdf: 'pbkdf2',
					saltSource: saltOverride,
					iterations,
					hash
				})
			})
		}

		if (kdf === 'hkdf') {
			assertValidKdfSalt(kdf, saltOverride, '[CWebCryptoAESCBCProvider]')
			const info = options?.info || this._kdfOptions?.info
			const infoKey = info ? (typeof info === 'string' ? info : CKeyManager.toBase64(info)) : ''
			const saltKey = typeof saltOverride === 'string' ? saltOverride : CKeyManager.toBase64(saltOverride!)
			const compoundKey = `${currentKeyId}:hkdf:${hash.toLowerCase()}:${infoKey}:${saltKey}`

			return await resolveCachedSaltDerivation({
				cache: this._decryptSaltCache,
				compoundKey,
				useSlotBudget: false,
				options,
				deriveTask: () => this._derivePassphraseCBCKeys({
					passphrase: rawKey as string,
					currentKeyId,
					kdf: 'hkdf',
					saltSource: saltOverride,
					hash,
					info
				})
			})
		}

		// Legacy 'none' decryption-only
		const noneCacheKey = `none:${currentKeyId}`
		const cachedNone = getLruCacheEntry(this._decryptKeyCache, noneCacheKey)
		if (cachedNone) return cachedNone

		const derived = await this._derivePassphraseCBCKeys({
			passphrase: rawKey as string,
			currentKeyId,
			kdf: 'none',
			hash
		})
		setLruCacheEntry(this._decryptKeyCache, noneCacheKey, derived)
		return derived
	}

	private async _resolveEncryptCBCKeys(
		keyProvider?: TCbcKeyProvider | IKeyPair,
		kdfOverride?: 'none' | 'pbkdf2' | 'hkdf',
		saltOverride?: string | Uint8Array | ArrayBuffer,
		options?: IEncryptionContext,
		iterationsOverride?: number
	): Promise<IDerivedCBCKeys> {
		const rawKey = await this.resolveRawKey(keyProvider)
		const currentKeyId = getSafeKeyIdentifier(rawKey)

		if (typeof rawKey !== 'string') {
			if (
				this._cachedEncKey &&
				this._cachedMacKey &&
				this._cachedKeyId === currentKeyId &&
				(this._cachedKdf === 'raw' || this._cachedKdf === 'hkdf-direct' || this._cachedKdf === 'direct-pair')
			) {
				return { encKey: this._cachedEncKey, macKey: this._cachedMacKey, kdf: this._cachedKdf, keyId: this._cachedKeyId }
			}
			const imported = await this._importNonPassphraseCBCKeys(rawKey, currentKeyId)
			if (imported) {
				if (!keyProvider || keyProvider === this.defaultKey) {
					this._cachedEncKey = imported.encKey
					this._cachedMacKey = imported.macKey
					this._cachedKdf = imported.kdf
					this._cachedKeyId = currentKeyId
				}
				return imported
			}
		}

		const kdf = (kdfOverride || options?.kdf || this._defaultKdf || 'pbkdf2').toLowerCase() as 'none' | 'pbkdf2' | 'hkdf'
		this._assertKdfAllowed(kdf, true, options)

		const hash = options?.kdfHash || this._kdfOptions?.hash || 'SHA-512'
		const info = options?.info || this._kdfOptions?.info
		const infoKey = info ? (typeof info === 'string' ? info : CKeyManager.toBase64(info)) : ''
		const explicitSalt = saltOverride || options?.kdfSalt

		const iterations = kdf === 'pbkdf2'
			? resolveAndValidatePbkdf2Iterations({
				iterationsOverride,
				optionsIterations: options?.kdfIterations,
				defaultIterations: this._kdfOptions?.iterations,
				optionsMaxAllowed: options?.maxAllowedIterations,
				providerMaxAllowed: this._maxAllowedIterations,
				context: '[CWebCryptoAESCBCProvider]'
			})
			: undefined

		if (explicitSalt) {
			const saltKey = typeof explicitSalt === 'string' ? explicitSalt : CKeyManager.toBase64(explicitSalt)
			const compoundKey = kdf === 'pbkdf2'
				? `${currentKeyId}:pbkdf2:${iterations}:${hash.toLowerCase()}:${saltKey}`
				: `${currentKeyId}:hkdf:${hash.toLowerCase()}:${infoKey}:${saltKey}`
			return await resolveCachedSaltDerivation({
				cache: this._encryptSaltCache,
				compoundKey,
				useSlotBudget: false,
				deriveTask: () => this._derivePassphraseCBCKeys({
					passphrase: rawKey as string,
					currentKeyId,
					kdf,
					saltSource: explicitSalt,
					iterations,
					hash,
					info
				})
			})
		}

		const matchesKdf = this._cachedKdf !== undefined && kdf === this._cachedKdf.toLowerCase()
		const matchesIter = kdf !== 'pbkdf2' || (this._cachedIter !== undefined && iterations === this._cachedIter)
		const matchesHash = this._cachedHash !== undefined && hash.toLowerCase() === this._cachedHash.toLowerCase()
		const matchesInfo = kdf !== 'hkdf' || (this._cachedInfoKey || '') === infoKey

		if (this._cachedEncKey && this._cachedMacKey && this._cachedKeyId === currentKeyId && matchesKdf && matchesIter && matchesHash && matchesInfo) {
			return { encKey: this._cachedEncKey, macKey: this._cachedMacKey, salt: this._cachedSalt, kdf: this._cachedKdf, iter: this._cachedIter, keyId: this._cachedKeyId }
		}

		const canDedupeInflight = kdf === 'pbkdf2'
		const inflightKey = canDedupeInflight ? `${currentKeyId}:pbkdf2:${iterations}:${hash.toLowerCase()}` : ''
		if (canDedupeInflight) {
			const existingInflight = this._inflightKeyCache.get(inflightKey)
			if (existingInflight) {
				return await existingInflight
			}
		}

		const derivePromise = (async (): Promise<IDerivedCBCKeys> => {
			const derived = await this._derivePassphraseCBCKeys({
				passphrase: rawKey as string,
				currentKeyId,
				kdf,
				saltSource: this._kdfOptions?.salt,
				iterations,
				hash,
				info
			})
			if (!keyProvider || keyProvider === this.defaultKey) {
				this._cachedEncKey = derived.encKey
				this._cachedMacKey = derived.macKey
				this._cachedSalt = derived.salt
				this._cachedKdf = derived.kdf || 'none'
				this._cachedIter = derived.iter
				this._cachedHash = hash
				this._cachedInfoKey = infoKey
				this._cachedKeyId = currentKeyId
			}
			return derived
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

	static override isEncrypted(payload: unknown): boolean {
		if (!payload || typeof payload !== 'object') return false
		const env = payload as Record<string, unknown>
		return env.__encrypted === true && typeof env.ciphertext === 'string' && typeof env.iv === 'string'
	}

	override isEncrypted(payload: unknown): boolean {
		return CWebCryptoAESCBCProvider.isEncrypted(payload)
	}

	protected override _assertSupportedEnvelopeAlgorithm(alg?: string): void {
		if (alg && alg !== 'AES-CBC-256+HMAC-SHA-256' && alg !== 'AES-CBC') {
			throw new Error(`[CWebCryptoAESCBCProvider] Wrong provider: expected AES-CBC, got '${alg}'. Use the correct provider to decrypt this payload.`)
		}
	}

	protected override async _resolveEncryptKeyMaterial(options?: IEncryptionContext): Promise<IDerivedCBCKeys> {
		return this.resolveCBCKeys(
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
		keyMaterial: IDerivedCBCKeys,
		aadBytes: Uint8Array | undefined,
		options?: IEncryptionContext
	): Promise<IEncryptedPayload> {
		const subtle = getSubtleCrypto()
		const iv = CKeyManager.randomBytes(16)

		const ciphertextBuffer = await subtle.encrypt(
			{ name: 'AES-CBC', iv: iv as BufferSource },
			keyMaterial.encKey,
			plaintextBytes as BufferSource
		)

		const ciphertextBytes = new Uint8Array(ciphertextBuffer)
		const alg = CWebCryptoAESCBCProvider._DEFAULT_MAC_ALG
		const macPayload = CWebCryptoAESCBCProvider.buildMacPayload(iv, ciphertextBytes, aadBytes, alg)
		const tagBuffer = await subtle.sign('HMAC', keyMaterial.macKey, macPayload as BufferSource)
		const kid = options?.kid || options?.keyId || options?.activeKid || this._configuredKid || this.activeKid
		const aadScheme = resolveAadScheme(options, aadBytes)

		return {
			__encrypted: true,
			ciphertext: CKeyManager.toBase64(ciphertextBuffer),
			iv: CKeyManager.toBase64(iv),
			tag: CKeyManager.toBase64(tagBuffer),
			alg,
			...(keyMaterial.salt ? { salt: keyMaterial.salt } : {}),
			...(keyMaterial.kdf && keyMaterial.kdf !== 'none' && keyMaterial.kdf !== 'raw' && keyMaterial.kdf !== 'hkdf-direct' && keyMaterial.kdf !== 'direct-pair' ? { kdf: keyMaterial.kdf } : {}),
			...(keyMaterial.iter ? { iter: keyMaterial.iter } : {}),
			...(kid ? { kid } : {}),
			...(aadBytes ? { aad: true, ...(aadScheme ? { aadScheme } : {}) } : {})
		}
	}

	protected override async _resolveDecryptKeyMaterial(
		payload: IEncryptedPayload,
		options?: IEncryptionContext
	): Promise<IDerivedCBCKeys> {
		if (!payload.tag) {
			throw new Error('[CWebCryptoAESCBCProvider] Decryption rejected: missing HMAC authentication tag')
		}
		const envelopeKey = this._resolveDecryptionKeyForEnvelope(payload, options)
		const effectiveKey = envelopeKey !== undefined ? envelopeKey : options?.key
		const kdfFromEnvelope = payload.kdf ? (payload.kdf.toLowerCase() as 'pbkdf2' | 'hkdf' | 'none') : 'none'
		const saltBytes = payload.salt ? CKeyManager.fromBase64(payload.salt) : undefined
		return this.resolveCBCKeys(
			effectiveKey,
			kdfFromEnvelope,
			saltBytes,
			options,
			payload.iter
		)
	}

	protected override async _unsealPayload(
		payload: IEncryptedPayload,
		keyMaterial: IDerivedCBCKeys,
		aadBytes: Uint8Array | undefined
	): Promise<ArrayBuffer> {
		const subtle = getSubtleCrypto()
		const iv = CKeyManager.fromBase64(payload.iv!)
		const ciphertext = CKeyManager.fromBase64(payload.ciphertext)
		const tag = CKeyManager.fromBase64(payload.tag!)

		// 1. Authenticate before decrypting (Encrypt-then-MAC)
		const macPayload = CWebCryptoAESCBCProvider.buildMacPayload(
			iv,
			ciphertext,
			aadBytes,
			payload.alg || CWebCryptoAESCBCProvider._DEFAULT_MAC_ALG
		)
		const isValid = await subtle.verify('HMAC', keyMaterial.macKey, tag as BufferSource, macPayload as BufferSource)
		if (!isValid) {
			throw new Error('HMAC authentication tag mismatch (tampered ciphertext or invalid key)')
		}

		// 2. Decrypt verified ciphertext
		return await subtle.decrypt(
			{ name: 'AES-CBC', iv: iv as BufferSource },
			keyMaterial.encKey,
			ciphertext as BufferSource
		)
	}
}

