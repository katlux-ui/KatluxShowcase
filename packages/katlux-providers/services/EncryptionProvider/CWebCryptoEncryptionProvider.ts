import type {
	IEncryptedPayload,
	IEncryptionContext,
	TKeyProvider,
	IKeyPair,
	IProviderEncryptionOptions,
	IKDFOptions
} from './types'
import { AEncryptionProvider } from './AEncryptionProvider'
import { CKeyManager } from './CKeyManager'
import { getSubtleCrypto, textEncoder, textDecoder, getKeyIdentifier } from './cryptoUtils'

export interface ICWebCryptoOptions {
	kdf?: 'none' | 'pbkdf2' | 'hkdf'
	kdfIterations?: number
	kdfHash?: 'SHA-256' | 'SHA-512'
	kdfSalt?: string | Uint8Array | ArrayBuffer
	info?: string | Uint8Array | ArrayBuffer
}

export class CWebCryptoEncryptionProvider extends AEncryptionProvider {
	private _defaultKdf: 'none' | 'pbkdf2' | 'hkdf' = 'pbkdf2'
	private _cachedKey?: CryptoKey
	private _kdfOptions?: IKDFOptions
	private _cachedSalt?: string
	private _cachedKdf?: string
	private _cachedIter?: number
	private _cachedHash?: string
	private _decryptSaltCache: Map<string, Promise<{ cryptoKey: CryptoKey; salt?: string; kdf?: string; iter?: number }>> = new Map()

	override setDefaultKey(key: TKeyProvider): void {
		super.setDefaultKey(key)
		this._cachedKey = undefined
		this._cachedSalt = undefined
		this._cachedKdf = undefined
		this._cachedIter = undefined
		this._cachedHash = undefined
		this._decryptSaltCache.clear()
	}

	override clearKeys(): void {
		super.clearKeys()
		this._cachedKey = undefined
		this._cachedSalt = undefined
		this._cachedKdf = undefined
		this._cachedIter = undefined
		this._cachedHash = undefined
		this._decryptSaltCache.clear()
	}

	constructor(key?: TKeyProvider | IKeyPair, options?: ICWebCryptoOptions) {
		super(key)
		if (options) {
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

	/**
	 * Derives or returns a CryptoKey for encryption/decryption based on KDF settings.
	 */
	private async resolveCryptoKey(
		keyProvider?: TKeyProvider | IKeyPair | any,
		kdfOverride?: 'none' | 'pbkdf2' | 'hkdf',
		saltOverride?: string | Uint8Array | ArrayBuffer,
		options?: IEncryptionContext,
		iterationsOverride?: number
	): Promise<{ cryptoKey: CryptoKey; salt?: string; kdf?: string; iter?: number }> {
		if (saltOverride) {
			const saltKey = typeof saltOverride === 'string' ? saltOverride : CKeyManager.toBase64(saltOverride)
			const keyId = getKeyIdentifier(keyProvider, this.defaultKey)
			const compoundKey = `${keyId}:${kdfOverride || ''}:${iterationsOverride || ''}:${options?.kdfHash || ''}:${saltKey}`

			let cached = this._decryptSaltCache.get(compoundKey)
			if (!cached) {
				cached = this._resolveCryptoKeyInternal(keyProvider, kdfOverride, saltOverride, options, iterationsOverride).catch(err => {
					this._decryptSaltCache.delete(compoundKey)
					throw err
				})
				if (this._decryptSaltCache.size >= 100) {
					const oldest = this._decryptSaltCache.keys().next().value
					if (oldest !== undefined) this._decryptSaltCache.delete(oldest)
				}
				this._decryptSaltCache.set(compoundKey, cached)
			} else {
				this._decryptSaltCache.delete(compoundKey)
				this._decryptSaltCache.set(compoundKey, cached)
			}
			return await cached
		}

		return await this._resolveCryptoKeyInternal(keyProvider, kdfOverride, saltOverride, options, iterationsOverride)
	}

	private async _resolveCryptoKeyInternal(
		keyProvider?: TKeyProvider | IKeyPair | any,
		kdfOverride?: 'none' | 'pbkdf2' | 'hkdf',
		saltOverride?: string | Uint8Array | ArrayBuffer,
		options?: IEncryptionContext,
		iterationsOverride?: number
	): Promise<{ cryptoKey: CryptoKey; salt?: string; kdf?: string; iter?: number }> {
		const rawKey = await this.resolveRawKey(keyProvider)

		// Direct CryptoKey provided
		if (typeof rawKey !== 'string' && (rawKey as CryptoKey).algorithm) {
			if (!keyProvider) {
				this._cachedKey = rawKey as CryptoKey
				this._cachedKdf = 'direct'
			}
			return { cryptoKey: rawKey as CryptoKey, kdf: 'direct' }
		}

		if (rawKey instanceof Uint8Array || rawKey instanceof ArrayBuffer) {
			if (!keyProvider && this._cachedKey && this._cachedKdf === 'raw') {
				return { cryptoKey: this._cachedKey, kdf: 'raw' }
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
			if (!keyProvider) {
				this._cachedKey = cryptoKey
				this._cachedKdf = 'raw'
			}
			return { cryptoKey, kdf: 'raw' }
		}

		const passphrase = rawKey as string
		const kdf = (kdfOverride || options?.kdf || this._defaultKdf || 'pbkdf2').toLowerCase() as 'none' | 'pbkdf2' | 'hkdf'

		// Fast path: reuse pre-warmed / cached key if parameters match
		const targetIter = iterationsOverride || options?.kdfIterations
		const targetHash = options?.kdfHash
		const matchesIter = !targetIter || (this._cachedIter !== undefined && targetIter === this._cachedIter)
		const matchesHash = !targetHash || (this._cachedHash !== undefined && targetHash.toLowerCase() === this._cachedHash.toLowerCase())
		const matchesKdf = this._cachedKdf !== undefined && kdf === this._cachedKdf.toLowerCase()
		const matchesSalt = !saltOverride || (this._cachedSalt !== undefined && saltOverride === this._cachedSalt)

		if (!keyProvider && this._cachedKey && matchesSalt && !options?.kdfSalt && matchesKdf && matchesIter && matchesHash) {
			return { cryptoKey: this._cachedKey, salt: this._cachedSalt, kdf: this._cachedKdf, iter: this._cachedIter }
		}

		// 1. PBKDF2
		if (kdf === 'pbkdf2') {
			const salt = saltOverride || options?.kdfSalt || this._kdfOptions?.salt
			const rawIterations = iterationsOverride || options?.kdfIterations || this._kdfOptions?.iterations || 310_000
			const iterations = Math.min(Math.max(rawIterations, 1000), 1_000_000)
			const hash = options?.kdfHash || this._kdfOptions?.hash || 'SHA-256'
			const derived = await CKeyManager.deriveKey(passphrase, {
				kdf: 'pbkdf2',
				salt,
				iterations,
				hash
			})
			if (!keyProvider && !saltOverride && !options?.kdfSalt) {
				this._cachedKey = derived.key
				this._cachedSalt = derived.salt
				this._cachedKdf = 'PBKDF2'
				this._cachedIter = iterations
				this._cachedHash = hash
			}
			return { cryptoKey: derived.key, salt: derived.salt, kdf: 'PBKDF2', iter: iterations }
		}

		// 2. HKDF
		if (kdf === 'hkdf') {
			const salt = saltOverride || options?.kdfSalt || this._kdfOptions?.salt
			const hash = options?.kdfHash || this._kdfOptions?.hash || 'SHA-256'
			const info = options?.info || this._kdfOptions?.info
			const derived = await CKeyManager.deriveKey(passphrase, {
				kdf: 'hkdf',
				salt,
				hash,
				info
			})
			if (!keyProvider && !saltOverride && !options?.kdfSalt) {
				this._cachedKey = derived.key
				this._cachedSalt = derived.salt
				this._cachedKdf = 'HKDF'
				this._cachedHash = hash
			}
			return { cryptoKey: derived.key, salt: derived.salt, kdf: 'HKDF' }
		}

		// 3. Fallback: SHA-256 digest directly (Backward compatible, zero salt)
		if (kdf === 'none') {
			console.warn(
				'[CWebCryptoEncryptionProvider] WARNING: Decrypting a legacy envelope with no KDF ' +
				'(raw SHA-256 key derivation). This is cryptographically weak. Migrate to pbkdf2 or hkdf.'
			)
		}

		if (!keyProvider && this._cachedKey && this._cachedKdf === 'none') {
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

		if (!keyProvider) {
			this._cachedKey = cryptoKey
			this._cachedKdf = 'none'
		}

		return { cryptoKey, kdf: 'none' }
	}

	static isEncrypted(payload: any): boolean {
		if (!payload || typeof payload !== 'object') return false
		return payload.__encrypted === true && typeof payload.ciphertext === 'string' && typeof payload.iv === 'string'
	}

	override isEncrypted(payload: any): boolean {
		return CWebCryptoEncryptionProvider.isEncrypted(payload)
	}

	override async warmupKey(options?: IEncryptionContext): Promise<void> {
		const res = await this.resolveCryptoKey(options?.key, undefined, undefined, options)
		if (!options?.key) {
			this._cachedKey = res.cryptoKey
			this._cachedSalt = res.salt
			this._cachedKdf = res.kdf
			this._cachedIter = res.iter
			this._cachedHash = options?.kdfHash || this._kdfOptions?.hash || 'SHA-256'
		}
	}

	/**
	 * Encrypts a single value into an AES-GCM envelope.
	 */
	async encryptValue(data: any, options?: IEncryptionContext): Promise<IEncryptedPayload> {
		const { cryptoKey, salt, kdf, iter } = await this.resolveCryptoKey(
			options?.key,
			options?.kdf as any,
			options?.kdfSalt,
			options
		)
		const subtle = getSubtleCrypto()
		const jsonString = JSON.stringify(data)
		const iv = CKeyManager.randomBytes(12)

		const ciphertextBuffer = await subtle.encrypt(
			{ name: 'AES-GCM', iv: iv as BufferSource },
			cryptoKey,
			textEncoder.encode(jsonString)
		)

		return {
			__encrypted: true,
			ciphertext: CKeyManager.toBase64(ciphertextBuffer),
			iv: CKeyManager.toBase64(iv),
			alg: 'AES-GCM',
			...(salt ? { salt } : {}),
			...(kdf && kdf !== 'none' && kdf !== 'raw' && kdf !== 'direct' ? { kdf } : {}),
			...(iter ? { iter } : {})
		}
	}

	/**
	 * Decrypts a single AES-GCM envelope back into its plaintext.
	 */
	async decryptValue(payload: IEncryptedPayload, options?: IEncryptionContext): Promise<any> {
		if (payload.alg && payload.alg !== 'AES-GCM') {
			throw new Error(`[CWebCryptoEncryptionProvider] Unsupported or mismatched algorithm: expected 'AES-GCM', got '${payload.alg}'`)
		}

		const kdfFromEnvelope = payload.kdf ? (payload.kdf.toLowerCase() as 'pbkdf2' | 'hkdf' | 'none') : 'none'
		const saltFromEnvelope = payload.salt ? CKeyManager.fromBase64(payload.salt) : undefined
		const iterFromEnvelope = payload.iter

		const { cryptoKey } = await this.resolveCryptoKey(
			options?.key,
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
				const combined = new Uint8Array(ciphertextBytes.length + tagBytes.length)
				combined.set(ciphertextBytes, 0)
				combined.set(tagBytes, ciphertextBytes.length)
				ciphertextBytes = combined
			}
			const decryptedBuffer = await subtle.decrypt(
				{ name: 'AES-GCM', iv: iv as BufferSource },
				cryptoKey,
				ciphertextBytes as BufferSource
			)

			try {
				const jsonString = textDecoder.decode(decryptedBuffer)
				return JSON.parse(jsonString)
			} finally {
				new Uint8Array(decryptedBuffer).fill(0)
			}
		} catch (err: any) {
			if (err instanceof SyntaxError) throw err
			throw new Error(`[CWebCryptoEncryptionProvider] Decryption failed: ${err?.message || 'Authentication tag mismatch or corrupted ciphertext'}`)
		}
	}

}

