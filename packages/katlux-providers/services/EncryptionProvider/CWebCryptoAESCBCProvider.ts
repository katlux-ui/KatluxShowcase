import type {
	IEncryptedPayload,
	IEncryptionContext,
	TKeyProvider,
	IKeyPair,
	IKDFOptions,
	TKdfStrategy,
	TKdfHash,
	TEncryptionAlgorithm
} from './types'
import { AEncryptionProvider } from './AEncryptionProvider'
import { CKeyManager } from './CKeyManager'
import {
	getSubtleCrypto,
	resolveInfoBytes,
	textEncoder,
	textDecoder,
	getSafeKeyIdentifier,
	DEFAULT_MAX_ALLOWED_ITERATIONS,
	attachSaltDerivationBudget,
	acquireSaltDerivationSlot
} from './cryptoUtils'

export interface ICWebCryptoAESCBCOptions {
	kdf?: TKdfStrategy
	kdfIterations?: number
	kdfHash?: TKdfHash
	kdfSalt?: string | Uint8Array | ArrayBuffer
	info?: string | Uint8Array | ArrayBuffer
	kid?: string
	keyId?: string
	keys?: Record<string, TKeyProvider | IKeyPair | any>
	activeKid?: string
	allowedKids?: string[]
	allowedAlgorithms?: TEncryptionAlgorithm[]
	allowInsecureKdf?: boolean
	maxAllowedIterations?: number
	maxSaltDerivations?: number
	hmacKey?: TKeyProvider
}

interface IDerivedCBCKeys {
	encKey: CryptoKey
	macKey: CryptoKey
	salt?: string
	kdf?: string
	iter?: number
	keyId?: string
}

/**
 * Authenticated AES-CBC-256 provider with Encrypt-then-MAC (HMAC-SHA-256).
 *
 * AES-CBC provides confidentiality but no integrity protection by itself.
 * This provider implements Encrypt-then-MAC: an HMAC-SHA-256 tag is computed
 * over the (IV || ciphertext) and stored in the envelope's `tag` field.
 * Upon decryption, the HMAC is strictly verified before CBC decryption to mitigate
 * padding oracle and bit-flipping attacks.
 */
export class CWebCryptoAESCBCProvider extends AEncryptionProvider {
	private _defaultKdf: TKdfStrategy = 'pbkdf2'
	private _allowInsecureKdf?: boolean
	private _maxAllowedIterations?: number
	private _cachedEncKey?: CryptoKey
	private _cachedMacKey?: CryptoKey
	private _cachedSalt?: string
	private _cachedKdf?: string
	private _cachedIter?: number
	private _cachedHash?: string
	private _cachedKeyId?: string
	private _configuredKid?: string
	private _kdfOptions?: IKDFOptions
	private _decryptSaltCache: Map<string, Promise<IDerivedCBCKeys>> = new Map()

	constructor(key?: TKeyProvider | IKeyPair | any, options?: ICWebCryptoAESCBCOptions) {
		if (
			key &&
			typeof key === 'object' &&
			!('algorithm' in key) &&
			!('publicKey' in key) &&
			!ArrayBuffer.isView(key) &&
			!(key instanceof ArrayBuffer) &&
			(key.keys || key.activeKid || key.allowedKids || key.kdf)
		) {
			options = key
			key = undefined
		}
		super(key, options)
		this.defaultAllowedAlgorithms = ['AES-CBC-256+HMAC-SHA-256', 'AES-CBC']
		if (options) {
			if (options.kid || (options as any).keyId) {
				this._configuredKid = options.kid || (options as any).keyId
			}
			if (options.activeKid) {
				this.activeKid = options.activeKid
			}
			if (options.allowInsecureKdf !== undefined) {
				this._allowInsecureKdf = options.allowInsecureKdf
			}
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

	override setDefaultKey(key: TKeyProvider | IKeyPair): void {
		super.setDefaultKey(key)
		this._cachedEncKey = undefined
		this._cachedMacKey = undefined
		this._cachedSalt = undefined
		this._cachedKdf = undefined
		this._cachedIter = undefined
		this._cachedHash = undefined
		this._cachedKeyId = undefined
		this._decryptSaltCache.clear()
	}

	override clearKeys(): void {
		super.clearKeys()
		this._cachedEncKey = undefined
		this._cachedMacKey = undefined
		this._cachedSalt = undefined
		this._cachedKdf = undefined
		this._cachedIter = undefined
		this._cachedHash = undefined
		this._cachedKeyId = undefined
		this._decryptSaltCache.clear()
	}

	private _assertStrictKdfAllowed(rawKey: any, kdf: string, options?: IEncryptionContext): void {
		if (
			typeof rawKey === 'string' &&
			kdf === 'none' &&
			options?.strict &&
			!options?.allowInsecureKdf &&
			!this._allowInsecureKdf &&
			!this.allowInsecureKdf
		) {
			throw new Error(
				`[CWebCryptoAESCBCProvider] ERR_INSECURE_KDF: Envelope with kdf: "none" (or missing kdf) is rejected under strict mode. Set allowInsecureKdf: true to permit insecure raw SHA-256 KDF.`
			)
		}
	}

	override async warmupKey(options?: IEncryptionContext): Promise<void> {
		const res = await this.resolveCBCKeys(options?.key, undefined, undefined, options)
		this._cachedEncKey = res.encKey
		this._cachedMacKey = res.macKey
		this._cachedSalt = res.salt
		this._cachedKdf = res.kdf
		this._cachedIter = res.iter
		this._cachedHash = options?.kdfHash || this._kdfOptions?.hash || 'SHA-512'
		this._cachedKeyId = res.keyId ?? getSafeKeyIdentifier(await this.resolveRawKey(options?.key))
	}

	/**
	 * Derives 64 bytes (512 bits) of key material:
	 * - Bytes 0..31 (256 bits) for AES-CBC encryption key
	 * - Bytes 32..63 (256 bits) for HMAC-SHA-256 authentication key
	 */
	private async resolveCBCKeys(
		keyProvider?: TKeyProvider | IKeyPair | any,
		kdfOverride?: 'none' | 'pbkdf2' | 'hkdf',
		saltOverride?: string | Uint8Array | ArrayBuffer,
		options?: IEncryptionContext,
		iterationsOverride?: number
	): Promise<IDerivedCBCKeys> {
		if (saltOverride) {
			const rawKey = await this.resolveRawKey(keyProvider)
			const saltKey = typeof saltOverride === 'string' ? saltOverride : CKeyManager.toBase64(saltOverride)
			const keyId = getSafeKeyIdentifier(rawKey)
			const effectiveHash = options?.kdfHash || this._kdfOptions?.hash || 'SHA-512'
			const compoundKey = `${keyId}:${kdfOverride || ''}:${iterationsOverride || ''}:${effectiveHash}:${saltKey}`

			let cached = this._decryptSaltCache.get(compoundKey)
			if (!cached) {
				const effectiveKdf = (kdfOverride || options?.kdf || this._defaultKdf || 'none').toLowerCase()
				const deriveTask = () => this._deriveCBCKeysInternal(rawKey, kdfOverride, saltOverride, options, iterationsOverride)
				const derivedPromise = (typeof rawKey === 'string' && effectiveKdf === 'pbkdf2')
					? acquireSaltDerivationSlot(options, compoundKey, deriveTask)
					: deriveTask()

				cached = derivedPromise.catch(err => {
					this._decryptSaltCache.delete(compoundKey)
					throw err
				})
				if (this._decryptSaltCache.size >= 100) {
					const oldestKey = this._decryptSaltCache.keys().next().value
					if (oldestKey !== undefined) {
						this._decryptSaltCache.delete(oldestKey)
					}
				}
				this._decryptSaltCache.set(compoundKey, cached)
			} else {
				const effectiveKdf = (kdfOverride || options?.kdf || this._defaultKdf || 'none').toLowerCase()
				this._assertStrictKdfAllowed(rawKey, effectiveKdf, options)
				this._decryptSaltCache.delete(compoundKey)
				this._decryptSaltCache.set(compoundKey, cached)
			}
			return await cached
		}

		return await this._deriveCBCKeysInternal(keyProvider, kdfOverride, saltOverride, options, iterationsOverride)
	}

	private async _deriveCBCKeysInternal(
		keyProvider?: TKeyProvider | IKeyPair | any,
		kdfOverride?: 'none' | 'pbkdf2' | 'hkdf',
		saltOverride?: string | Uint8Array | ArrayBuffer,
		options?: IEncryptionContext,
		iterationsOverride?: number
	): Promise<IDerivedCBCKeys> {
		const rawKey = await this.resolveRawKey(keyProvider)
		const currentKeyId = getSafeKeyIdentifier(rawKey)
		const subtle = getSubtleCrypto()

		// Fast path: reuse pre-warmed / cached keys for encryption
		const targetIter = iterationsOverride || options?.kdfIterations || this._kdfOptions?.iterations
		const targetHash = options?.kdfHash || this._kdfOptions?.hash || 'SHA-512'
		const matchesIter = !targetIter || (this._cachedIter !== undefined && targetIter === this._cachedIter)
		const matchesHash = this._cachedHash !== undefined && targetHash.toLowerCase() === this._cachedHash.toLowerCase()
		const effectiveKdf = (kdfOverride || options?.kdf || this._defaultKdf || 'none').toLowerCase()
		this._assertStrictKdfAllowed(rawKey, effectiveKdf, options)
		const matchesKdf = this._cachedKdf === 'raw' || this._cachedKdf === 'hkdf-direct' || this._cachedKdf === 'direct-pair' || (this._cachedKdf !== undefined && effectiveKdf === this._cachedKdf.toLowerCase())

		if (this._cachedEncKey && this._cachedMacKey && !saltOverride && !options?.kdfSalt && matchesKdf && matchesIter && matchesHash) {
			if (this._cachedKeyId === currentKeyId) {
				return { encKey: this._cachedEncKey, macKey: this._cachedMacKey, salt: this._cachedSalt, kdf: this._cachedKdf, iter: this._cachedIter, keyId: this._cachedKeyId }
			}
		}

		// Pre-derived key pair handling: { encKey, macKey } (supports non-extractable CryptoKeys)
		if (
			rawKey &&
			typeof rawKey === 'object' &&
			'encKey' in rawKey &&
			'macKey' in rawKey &&
			(rawKey as any).encKey?.algorithm &&
			(rawKey as any).macKey?.algorithm
		) {
			const encKey = (rawKey as any).encKey as CryptoKey
			const macKey = (rawKey as any).macKey as CryptoKey
			if (!keyProvider) {
				this._cachedEncKey = encKey
				this._cachedMacKey = macKey
				this._cachedKdf = 'direct-pair'
				this._cachedKeyId = currentKeyId
			}
			return { encKey, macKey, kdf: 'direct-pair', keyId: currentKeyId }
		}

		// Direct CryptoKey handling: derive companion keys via HKDF with domain separation
		if (typeof rawKey !== 'string' && (rawKey as CryptoKey).algorithm) {
			const cryptoKey = rawKey as CryptoKey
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
			if (!keyProvider) {
				this._cachedEncKey = encKey
				this._cachedMacKey = macKey
				this._cachedKdf = 'hkdf-direct'
				this._cachedKeyId = currentKeyId
			}
			return { encKey, macKey, kdf: 'hkdf-direct', keyId: currentKeyId }
		}

		// Raw binary key handling (Uint8Array or ArrayBuffer)
		if (rawKey instanceof Uint8Array || rawKey instanceof ArrayBuffer) {
			const rawBytes = rawKey instanceof Uint8Array ? rawKey : new Uint8Array(rawKey)
			if (rawBytes.length === 64) {
				// 64-byte key: split directly into 32-byte AES-CBC and 32-byte HMAC keys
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
				if (!keyProvider) {
					this._cachedEncKey = encKey
					this._cachedMacKey = macKey
					this._cachedKdf = 'raw'
					this._cachedKeyId = currentKeyId
				}
				return { encKey, macKey, kdf: 'raw', keyId: currentKeyId }
			}

			if (rawBytes.length === 32) {
				// 32-byte key: derive companion keys via HKDF with domain separation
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
				if (!keyProvider) {
					this._cachedEncKey = encKey
					this._cachedMacKey = macKey
					this._cachedKdf = 'raw'
					this._cachedKeyId = currentKeyId
				}
				return { encKey, macKey, kdf: 'raw', keyId: currentKeyId }
			}

			throw new Error(
				`[CWebCryptoAESCBCProvider] AES-CBC requires a 32-byte or 64-byte key. Received a binary key of ${rawBytes.length} bytes. Provide exactly 32 bytes (for HKDF companion key derivation) or 64 bytes (split AES/HMAC), or a string passphrase.`
			)
		}

		const passphraseBytes: BufferSource = textEncoder.encode(rawKey as string)
		const kdf = (kdfOverride || options?.kdf || this._defaultKdf || 'none').toLowerCase() as 'none' | 'pbkdf2' | 'hkdf'

		if (kdf === 'hkdf' && typeof rawKey === 'string') {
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
				const s = saltOverride || options?.kdfSalt || this._kdfOptions?.salt
				const saltBytes = CKeyManager.resolveSalt(s as any)
				saltStr = CKeyManager.toBase64(saltBytes)
				kdfType = 'PBKDF2'
				const rawIter = iterationsOverride || options?.kdfIterations || this._kdfOptions?.iterations || 310_000
				const maxAllowed = options?.maxAllowedIterations ?? this._maxAllowedIterations ?? DEFAULT_MAX_ALLOWED_ITERATIONS
				if (rawIter > maxAllowed) {
					throw new Error(`[CWebCryptoAESCBCProvider] ERR_EXCESSIVE_KDF_ITERATIONS: PBKDF2 iterations (${rawIter}) exceed maximum allowed ceiling of ${maxAllowed}.`)
				}
				const iterations = Math.min(Math.max(rawIter, 1000), maxAllowed)
				iterNum = iterations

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
						iterations,
						hash: options?.kdfHash || this._kdfOptions?.hash || 'SHA-512'
					},
					baseKey,
					512
				)
			} else if (kdf === 'hkdf') {
				const s = saltOverride || options?.kdfSalt || this._kdfOptions?.salt
				const saltBytes = CKeyManager.resolveSalt(s as any)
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
						info: resolveInfoBytes(options?.info || this._kdfOptions?.info, 'katlux-aescbc-hmac-key') as BufferSource,
						hash: options?.kdfHash || this._kdfOptions?.hash || 'SHA-512'
					},
					baseKey,
					512
				)
			} else {
				// 'none': SHA-512 digest gives 512 bits directly
				raw512 = await subtle.digest('SHA-512', passphraseBytes)
			}
		} finally {
			if (typeof rawKey === 'string') {
				(passphraseBytes as Uint8Array).fill(0)
			}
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

		if (!keyProvider && !saltOverride && !options?.kdfSalt) {
			this._cachedEncKey = encKey
			this._cachedMacKey = macKey
			this._cachedSalt = saltStr
			this._cachedKdf = kdfType || 'none'
			this._cachedIter = iterNum
			this._cachedHash = options?.kdfHash || this._kdfOptions?.hash || 'SHA-512'
			this._cachedKeyId = currentKeyId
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

	static override isEncrypted(payload: any): boolean {
		if (!payload || typeof payload !== 'object') return false
		return payload.__encrypted === true && typeof payload.ciphertext === 'string' && typeof payload.iv === 'string'
	}

	override isEncrypted(payload: any): boolean {
		return CWebCryptoAESCBCProvider.isEncrypted(payload)
	}

	/**
	 * Encrypts a single value into an authenticated AES-CBC-256+HMAC-SHA-256 envelope.
	 */
	async encryptValue(data: any, options?: IEncryptionContext): Promise<IEncryptedPayload> {
		const outboundOptions = this._resolveOutboundKeyringOptions(options)
		const { encKey, macKey, salt, kdf, iter } = await this.resolveCBCKeys(
			outboundOptions?.key,
			outboundOptions?.kdf as any,
			outboundOptions?.kdfSalt,
			outboundOptions
		)
		const subtle = getSubtleCrypto()

		const jsonString = JSON.stringify(data)
		const iv = CKeyManager.randomBytes(16)

		const ciphertextBuffer = await subtle.encrypt(
			{ name: 'AES-CBC', iv: iv as BufferSource },
			encKey,
			textEncoder.encode(jsonString)
		)

		const ciphertextBytes = new Uint8Array(ciphertextBuffer)

		const aad = this._resolveEffectiveAad(outboundOptions)
		let hasAad = false
		let aadBytes = new Uint8Array(0)
		if (aad) {
			if (typeof aad === 'string') {
				aadBytes = textEncoder.encode(aad)
			} else if (aad instanceof Uint8Array) {
				aadBytes = new Uint8Array(aad)
			} else {
				aadBytes = new Uint8Array(aad as ArrayBuffer)
			}
			if (aadBytes.byteLength > 0) {
				hasAad = true
			}
		}

		// Encrypt-then-MAC: HMAC over (iv || ciphertext || [len(aad) || aad])
		let macPayload: Uint8Array
		if (hasAad) {
			macPayload = new Uint8Array(iv.length + ciphertextBytes.length + 4 + aadBytes.length)
			macPayload.set(iv, 0)
			macPayload.set(ciphertextBytes, iv.length)
			const view = new DataView(macPayload.buffer, macPayload.byteOffset, macPayload.byteLength)
			view.setUint32(iv.length + ciphertextBytes.length, aadBytes.length, false)
			macPayload.set(aadBytes, iv.length + ciphertextBytes.length + 4)
		} else {
			macPayload = new Uint8Array(iv.length + ciphertextBytes.length)
			macPayload.set(iv, 0)
			macPayload.set(ciphertextBytes, iv.length)
		}

		const tagBuffer = await subtle.sign('HMAC', macKey, macPayload as BufferSource)
		const kid = outboundOptions?.kid || outboundOptions?.keyId || outboundOptions?.activeKid || this._configuredKid || this.activeKid

		return {
			__encrypted: true,
			ciphertext: CKeyManager.toBase64(ciphertextBuffer),
			iv: CKeyManager.toBase64(iv),
			tag: CKeyManager.toBase64(tagBuffer),
			alg: 'AES-CBC-256+HMAC-SHA-256',
			...(salt ? { salt } : {}),
			...(kdf && kdf !== 'none' && kdf !== 'raw' && kdf !== 'hkdf-direct' && kdf !== 'direct-pair' ? { kdf } : {}),
			...(iter ? { iter } : {}),
			...(kid ? { kid } : {}),
			...(hasAad ? { aad: true } : {})
		}
	}

	/**
	 * Decrypts a single AES-CBC-256+HMAC-SHA-256 envelope back into its plaintext.
	 */
	async decryptValue(payload: IEncryptedPayload, options?: IEncryptionContext): Promise<any> {
		options = attachSaltDerivationBudget(options, this.maxSaltDerivations)
		const metaErr = this._validateEnvelopeMetadata(payload, options)
		if (metaErr) throw metaErr

		if (payload.alg && payload.alg !== 'AES-CBC-256+HMAC-SHA-256' && payload.alg !== 'AES-CBC') {
			throw new Error(`[CWebCryptoAESCBCProvider] Wrong provider: expected AES-CBC, got '${payload.alg}'. Use the correct provider to decrypt this payload.`)
		}

		if (!payload.tag) {
			throw new Error('[CWebCryptoAESCBCProvider] Decryption rejected: missing HMAC authentication tag')
		}

		const effectiveKeys = options?.keys || this.keys
		const effectiveAllowedKids = options?.allowedKids || this.allowedKids
		const allowedKids = effectiveAllowedKids ?? (effectiveKeys ? Object.keys(effectiveKeys) : undefined)
		if (allowedKids && allowedKids.length > 0) {
			if (payload.kid && !allowedKids.includes(payload.kid)) {
				throw new Error(`[CWebCryptoAESCBCProvider] Unauthorized key: kid '${payload.kid}' is not in allowedKids.`)
			}
			if (options?.strict && !payload.kid) {
				throw new Error(`[CWebCryptoAESCBCProvider] Unauthorized key: missing kid in envelope while allowedKids is enforced under strict mode.`)
			}
		}

		const maxAllowed = options?.maxAllowedIterations ?? this._maxAllowedIterations ?? DEFAULT_MAX_ALLOWED_ITERATIONS
		if (typeof payload.iter === 'number' && payload.iter > maxAllowed) {
			throw new Error(`[CWebCryptoAESCBCProvider] ERR_EXCESSIVE_KDF_ITERATIONS: PBKDF2 iterations (${payload.iter}) exceed maximum allowed ceiling of ${maxAllowed}.`)
		}

		const envelopeKey = this._resolveDecryptionKeyForEnvelope(payload, options)
		const effectiveKey = envelopeKey !== undefined ? envelopeKey : options?.key
		const kdfFromEnvelope = payload.kdf ? (payload.kdf.toLowerCase() as 'pbkdf2' | 'hkdf' | 'none') : 'none'
		const saltBytes = payload.salt ? CKeyManager.fromBase64(payload.salt) : undefined
		const { encKey, macKey } = await this.resolveCBCKeys(
			effectiveKey,
			kdfFromEnvelope,
			saltBytes,
			options,
			payload.iter
		)

		const subtle = getSubtleCrypto()

		const aad = this._resolveEffectiveAad(options, true)
		let hasAad = false
		let aadBytes = new Uint8Array(0)

		const aadExpected = Boolean(
			aad ||
			options?.aad !== undefined ||
			options?.baseAad !== undefined ||
			options?.bindRequestContextAad === true ||
			(options?.aadFields && options.aadFields.length > 0)
		)

		if (options?.strict && aadExpected) {
			if (payload.aad === false) {
				throw new Error('[CWebCryptoAESCBCProvider] ERR_STRICT_AAD_VIOLATION: Envelope explicitly specifies aad=false but AAD is required under strict mode.')
			}
			if (!aad) {
				throw new Error('[CWebCryptoAESCBCProvider] ERR_STRICT_AAD_VIOLATION: Expected Authenticated Additional Data (AAD) is missing under strict mode.')
			}
		}

		if (payload.aad === true && !aad) {
			const prefix = options?.strict ? '[CWebCryptoAESCBCProvider] ERR_STRICT_AAD_VIOLATION:' : '[CWebCryptoAESCBCProvider]'
			throw new Error(`${prefix} Payload requires Authenticated Additional Data (AAD) for decryption, but none was provided.`)
		}

		const shouldApplyAad = payload.aad === true || (payload.aad !== false && (options?.strict || options?.bindRequestContextAad === true || options?.aad !== undefined || Boolean(aad)))
		if (shouldApplyAad && aad) {
			if (typeof aad === 'string') {
				aadBytes = textEncoder.encode(aad)
			} else if (aad instanceof Uint8Array) {
				aadBytes = new Uint8Array(aad)
			} else {
				aadBytes = new Uint8Array(aad as ArrayBuffer)
			}
			if (aadBytes.byteLength > 0) {
				hasAad = true
			}
		}

		try {
			const iv = CKeyManager.fromBase64(payload.iv!)
			const ciphertext = CKeyManager.fromBase64(payload.ciphertext)
			const tag = CKeyManager.fromBase64(payload.tag)

			// 1. Authenticate before decrypting (Encrypt-then-MAC)
			let macPayload: Uint8Array
			if (hasAad) {
				macPayload = new Uint8Array(iv.length + ciphertext.length + 4 + aadBytes.length)
				macPayload.set(iv, 0)
				macPayload.set(ciphertext, iv.length)
				const view = new DataView(macPayload.buffer, macPayload.byteOffset, macPayload.byteLength)
				view.setUint32(iv.length + ciphertext.length, aadBytes.length, false)
				macPayload.set(aadBytes, iv.length + ciphertext.length + 4)
			} else {
				macPayload = new Uint8Array(iv.length + ciphertext.length)
				macPayload.set(iv, 0)
				macPayload.set(ciphertext, iv.length)
			}

			let isValid = await subtle.verify('HMAC', macKey, tag as BufferSource, macPayload as BufferSource)
			if (!isValid && !payload.aad && hasAad && !options?.strict) {
				const fallbackMacPayload = new Uint8Array(iv.length + ciphertext.length)
				fallbackMacPayload.set(iv, 0)
				fallbackMacPayload.set(ciphertext, iv.length)
				isValid = await subtle.verify('HMAC', macKey, tag as BufferSource, fallbackMacPayload as BufferSource)
			}
			if (!isValid) {
				throw new Error('HMAC authentication tag mismatch (tampered ciphertext or invalid key)')
			}

			// 2. Decrypt verified ciphertext
			const decryptedBuffer = await subtle.decrypt(
				{ name: 'AES-CBC', iv: iv as BufferSource },
				encKey,
				ciphertext as BufferSource
			)

			try {
				const jsonString = textDecoder.decode(decryptedBuffer)
				return JSON.parse(jsonString)
			} finally {
				new Uint8Array(decryptedBuffer).fill(0)
			}
		} catch (err: any) {
			if (err instanceof SyntaxError) throw err
			throw new Error(`[CWebCryptoAESCBCProvider] Decryption failed: ${err?.message || 'Invalid key or tampered ciphertext'}`)
		}
	}
}

