import * as crypto from 'node:crypto'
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
	safeSetProperty,
	getSafeKeyIdentifier,
	isAuthOrDecryptionError,
	DEFAULT_MAX_ALLOWED_ITERATIONS,
	attachSaltDerivationBudget,
	acquireSaltDerivationSlot,
	claimSaltDerivationSlotSync
} from './cryptoUtils'

export interface ICNodeCryptoOptions {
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
 * Server-side synchronous AES-GCM-256 encryption provider using Node.js native `node:crypto`.
 *
 * Fully interoperable with `CWebCryptoEncryptionProvider`:
 * - Data encrypted by `CNodeCryptoEncryptionProvider` can be decrypted by `CWebCryptoEncryptionProvider`.
 * - Data encrypted by `CWebCryptoEncryptionProvider` can be decrypted by `CNodeCryptoEncryptionProvider`.
 *
 * Provides both synchronous (`encryptSync`, `decryptSync`) and standard Promise-based
 * (`encrypt`, `decrypt`) methods for Nitro routes, worker threads, and CLI tools.
 */
export class CNodeCryptoEncryptionProvider extends AEncryptionProvider {
	/**
	 * Cryptographically secure random bytes generator for Node.js.
	 */
	static randomBytes(length: number): Buffer {
		return crypto.randomBytes(length)
	}

	/**
	 * Creates a decipher instance for AES decryption in Node.js.
	 */
	static createDecipheriv(algorithm: string, key: crypto.CipherKey, iv: crypto.BinaryLike | null, options?: crypto.CipherCCMOptions): crypto.DecipherGCM {
		return (crypto.createDecipheriv as any)(algorithm, key, iv, options)
	}

	private _defaultKdf: TKdfStrategy = 'pbkdf2'
	private _allowInsecureKdf?: boolean
	private _maxAllowedIterations?: number
	private _kdfOptions?: IKDFOptions
	private _cachedKey?: Buffer
	private _cachedSalt?: string
	private _cachedKdf?: string
	private _cachedIter?: number
	private _cachedHash?: string
	private _cachedKeyId?: string
	private _configuredKid?: string
	private _keyringCache: Map<string, { key: Buffer; salt?: string; kdf?: string; iter?: number }> = new Map()
	private _decryptSaltCache: Map<string, { key: Buffer; salt?: string; kdf?: string; iter?: number }> = new Map()
	private _inFlightSaltDerivations: Map<string, Promise<{ key: Buffer; salt?: string; kdf?: string; iter?: number }>> = new Map()

	private isKeyRetained(key: Buffer): boolean {
		if (key === this._cachedKey) return true
		for (const entry of this._keyringCache.values()) {
			if (entry.key === key) return true
		}
		for (const entry of this._decryptSaltCache.values()) {
			if (entry.key === key) return true
		}
		return false
	}

	override setDefaultKey(key: TKeyProvider): void {
		super.setDefaultKey(key)
		if (this._cachedKey) {
			this._cachedKey.fill(0)
			this._cachedKey = undefined
		}
		for (const entry of this._keyringCache.values()) {
			if (entry.key !== this._cachedKey) {
				entry.key.fill(0)
			}
		}
		this._keyringCache.clear()
		for (const entry of this._decryptSaltCache.values()) {
			if (entry.key !== this._cachedKey) {
				entry.key.fill(0)
			}
		}
		this._decryptSaltCache.clear()
		this._inFlightSaltDerivations.clear()
		this._cachedSalt = undefined
		this._cachedKdf = undefined
		this._cachedIter = undefined
		this._cachedHash = undefined
		this._cachedKeyId = undefined
	}

	override clearKeys(): void {
		super.clearKeys()
		if (this._cachedKey) {
			this._cachedKey.fill(0)
			this._cachedKey = undefined
		}
		for (const entry of this._keyringCache.values()) {
			if (entry.key !== this._cachedKey) {
				entry.key.fill(0)
			}
		}
		this._keyringCache.clear()
		for (const entry of this._decryptSaltCache.values()) {
			if (entry.key !== this._cachedKey) {
				entry.key.fill(0)
			}
		}
		this._decryptSaltCache.clear()
		this._inFlightSaltDerivations.clear()
		this._cachedSalt = undefined
		this._cachedKdf = undefined
		this._cachedIter = undefined
		this._cachedHash = undefined
		this._cachedKeyId = undefined
	}

	override setKeyring(keys: Record<string, TKeyProvider | IKeyPair>, activeKid?: string): void {
		super.setKeyring(keys, activeKid)
		for (const entry of this._decryptSaltCache.values()) {
			if (entry.key !== this._cachedKey) {
				entry.key.fill(0)
			}
		}
		this._decryptSaltCache.clear()
		this._inFlightSaltDerivations.clear()
		this._keyringCache.clear()
	}

	override async warmupKey(options?: IEncryptionContext): Promise<void> {
		const effectiveKeys = options?.keys || this.keys
		if (effectiveKeys && Object.keys(effectiveKeys).length > 0) {
			const promises = Object.entries(effectiveKeys).map(async ([kid, keyProv]) => {
				const res = await this.deriveKeyAsync(keyProv, undefined, undefined, { ...options, key: keyProv, kid })
				const raw = await this.resolveRawKeyAsync(keyProv)
				const keyId = getSafeKeyIdentifier(raw)
				this._keyringCache.set(keyId, res)
				this._keyringCache.set(`kid:${kid}`, res)
				return { kid, res }
			})
			const results = await Promise.all(promises)
			const effectiveActiveKid = options?.activeKid || this.activeKid
			const primary = (effectiveActiveKid && results.find(r => r.kid === effectiveActiveKid)?.res) || results[0]?.res
			if (primary) {
				this._cachedKey = primary.key
				this._cachedSalt = primary.salt
				this._cachedKdf = primary.kdf
				this._cachedIter = primary.iter
				this._cachedHash = options?.kdfHash || this._kdfOptions?.hash || 'SHA-256'
				this._cachedKeyId = getSafeKeyIdentifier(await this.resolveRawKeyAsync(options?.key))
			}
			return
		}

		const res = await this.deriveKeyAsync(options?.key, undefined, undefined, options)
		if (!options?.key) {
			this._cachedKey = res.key
			this._cachedSalt = res.salt
			this._cachedKdf = res.kdf
			this._cachedIter = res.iter
			this._cachedHash = options?.kdfHash || this._kdfOptions?.hash || 'SHA-256'
			this._cachedKeyId = getSafeKeyIdentifier(await this.resolveRawKeyAsync(options?.key))
		}
	}

	/**
	 * Synchronously pre-derives and caches the encryption key for subsequent synchronous operations.
	 */
	warmupKeySync(options?: IEncryptionContext): void {
		const effectiveKeys = options?.keys || this.keys
		if (effectiveKeys && Object.keys(effectiveKeys).length > 0) {
			const entries = Object.entries(effectiveKeys)
			const results: { kid: string; res: { key: Buffer; salt?: string; kdf?: string; iter?: number } }[] = []
			for (const [kid, keyProv] of entries) {
				const res = this.deriveKeySync(keyProv, undefined, undefined, { ...options, key: keyProv, kid })
				const raw = this.resolveRawKeySync(keyProv)
				const keyId = getSafeKeyIdentifier(raw)
				this._keyringCache.set(keyId, res)
				this._keyringCache.set(`kid:${kid}`, res)
				results.push({ kid, res })
			}
			const effectiveActiveKid = options?.activeKid || this.activeKid
			const primary = (effectiveActiveKid && results.find(r => r.kid === effectiveActiveKid)?.res) || results[0]?.res
			if (primary) {
				this._cachedKey = primary.key
				this._cachedSalt = primary.salt
				this._cachedKdf = primary.kdf
				this._cachedIter = primary.iter
				this._cachedHash = options?.kdfHash || this._kdfOptions?.hash || 'SHA-256'
				this._cachedKeyId = getSafeKeyIdentifier(this.resolveRawKeySync(options?.key))
			}
			return
		}

		const res = this.deriveKeySync(options?.key, undefined, undefined, options)
		if (!options?.key) {
			this._cachedKey = res.key
			this._cachedSalt = res.salt
			this._cachedKdf = res.kdf
			this._cachedIter = res.iter
			this._cachedHash = options?.kdfHash || this._kdfOptions?.hash || 'SHA-256'
			this._cachedKeyId = getSafeKeyIdentifier(this.resolveRawKeySync(options?.key))
		}
	}

	private resolveInfoBuffer(infoRaw?: string | Uint8Array | ArrayBuffer): Buffer {
		if (!infoRaw) return Buffer.from('katlux-derived-aes-key')
		if (Buffer.isBuffer(infoRaw)) return infoRaw as Buffer
		if (infoRaw instanceof Uint8Array) return Buffer.from(infoRaw.buffer, infoRaw.byteOffset, infoRaw.byteLength)
		if (typeof infoRaw === 'string') return Buffer.from(infoRaw, 'utf8')
		return Buffer.from(infoRaw as ArrayBuffer)
	}

	constructor(key?: TKeyProvider | IKeyPair, options?: ICNodeCryptoOptions) {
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

	private resolveRawKeySync(keyProvider?: TKeyProvider | IKeyPair | any): string | Buffer {
		const target = keyProvider || (this.activeKid && this.keys ? this.keys[this.activeKid] : undefined) || this.defaultKey
		if (!target) {
			throw new Error('[CNodeCryptoEncryptionProvider] No encryption key or keyProvider was supplied.')
		}

		let rawKey: any
		if (typeof target === 'function') {
			rawKey = (target as any)()
			if (rawKey instanceof Promise) {
				throw new Error('[CNodeCryptoEncryptionProvider] Async keyProvider functions cannot be used with synchronous methods. Use a string, Buffer, or pre-resolved key.')
			}
		} else {
			rawKey = target
		}

		if (
			!rawKey ||
			(typeof rawKey === 'string' && rawKey.trim().length === 0) ||
			(typeof rawKey === 'object' && 'byteLength' in rawKey && (rawKey as any).byteLength === 0)
		) {
			throw new Error('[CNodeCryptoEncryptionProvider] Key provider resolved to empty or undefined key.')
		}

		if (typeof rawKey === 'object') {
			if (Buffer.isBuffer(rawKey)) {
				// already a Buffer
			} else if (rawKey instanceof ArrayBuffer) {
				rawKey = Buffer.from(rawKey)
			} else if (rawKey instanceof Uint8Array) {
				rawKey = Buffer.from(rawKey.buffer, rawKey.byteOffset, rawKey.byteLength)
			} else {
				throw new Error(
					'[CNodeCryptoEncryptionProvider] CryptoKey objects cannot be used with the ' +
					'synchronous Node.js provider. Use a string passphrase, Buffer, or ArrayBuffer.'
				)
			}
		}

		return rawKey
	}

	private async resolveRawKeyAsync(keyProvider?: TKeyProvider | IKeyPair | any): Promise<string | Buffer> {
		const target = keyProvider || (this.activeKid && this.keys ? this.keys[this.activeKid] : undefined) || this.defaultKey
		if (!target) {
			throw new Error('[CNodeCryptoEncryptionProvider] No encryption key or keyProvider was supplied.')
		}

		let rawKey: any
		if (typeof target === 'function') {
			rawKey = await target()
		} else {
			rawKey = target
		}

		if (
			!rawKey ||
			(typeof rawKey === 'string' && rawKey.trim().length === 0) ||
			(typeof rawKey === 'object' && 'byteLength' in rawKey && (rawKey as any).byteLength === 0)
		) {
			throw new Error('[CNodeCryptoEncryptionProvider] Key provider resolved to empty or undefined key.')
		}

		if (typeof rawKey === 'object') {
			if (Buffer.isBuffer(rawKey)) {
				// already a Buffer
			} else if (rawKey instanceof ArrayBuffer) {
				rawKey = Buffer.from(rawKey)
			} else if (rawKey instanceof Uint8Array) {
				rawKey = Buffer.from(rawKey.buffer, rawKey.byteOffset, rawKey.byteLength)
			} else {
				throw new Error(
					'[CNodeCryptoEncryptionProvider] CryptoKey objects cannot be used with the ' +
					'Node.js provider. Use a string passphrase, Buffer, or ArrayBuffer.'
				)
			}
		}

		return rawKey
	}

	private _assertKdfAllowed(kdf: string, isEncrypt: boolean, options?: IEncryptionContext): void {
		if (kdf !== 'pbkdf2' && kdf !== 'hkdf' && kdf !== 'none') {
			throw new Error(`[CNodeCryptoEncryptionProvider] Unsupported KDF strategy: '${kdf}'. Expected 'pbkdf2', 'hkdf', or 'none'.`)
		}
		if (kdf === 'none') {
			if (isEncrypt) {
				throw new Error(`[CNodeCryptoEncryptionProvider] ERR_INSECURE_KDF: Encryption with kdf: 'none' is disallowed.`)
			}
			const allowInsecure = Boolean(options?.allowInsecureKdf ?? this._allowInsecureKdf ?? this.allowInsecureKdf)
			if (!allowInsecure) {
				throw new Error(`[CNodeCryptoEncryptionProvider] ERR_INSECURE_KDF: Decrypting legacy envelopes with kdf: 'none' (or missing kdf) requires allowInsecureKdf: true.`)
			}
		}
	}

	private deriveKeySync(
		keyProvider?: TKeyProvider | IKeyPair | any,
		kdfOverride?: 'none' | 'pbkdf2' | 'hkdf',
		saltOverride?: string | Uint8Array | ArrayBuffer,
		options?: IEncryptionContext,
		iterationsOverride?: number,
		isEncrypt: boolean = false
	): { key: Buffer; salt?: string; kdf?: string; iter?: number } {
		const raw = this.resolveRawKeySync(keyProvider)
		const currentKeyId = getSafeKeyIdentifier(raw)
		if (Buffer.isBuffer(raw)) {
			if (raw.length === 32) {
				const cached = this._keyringCache.get(currentKeyId)
				if (cached) return cached
				const res = { key: Buffer.from(raw), kdf: 'raw' }
				this._keyringCache.set(currentKeyId, res)
				if (!keyProvider || keyProvider === this.defaultKey) {
					this._cachedKey = res.key
					this._cachedKdf = 'raw'
					this._cachedKeyId = currentKeyId
				}
				return res
			}
			throw new Error(
				`[CNodeCryptoEncryptionProvider] AES-GCM-256 requires a 32-byte key. Received a Buffer of ${raw.length} bytes. Provide exactly 32 bytes or a string passphrase.`
			)
		}

		const passphrase = raw as string
		const kdf = (kdfOverride || options?.kdf || this._defaultKdf || 'pbkdf2').toLowerCase() as 'none' | 'pbkdf2' | 'hkdf'
		this._assertKdfAllowed(kdf, isEncrypt, options)
		if (kdf === 'none') {
			console.warn(
				'[CNodeCryptoEncryptionProvider] WARNING: Decrypting a legacy envelope with no KDF ' +
				'(raw SHA-256 key derivation). This is cryptographically weak. Migrate to pbkdf2 or hkdf.'
			)
		}

		// Fast path: reuse pre-warmed / cached key if parameters match
		const targetIter = iterationsOverride || options?.kdfIterations
		const targetHash = options?.kdfHash
		const matchesIter = !targetIter || (this._cachedIter !== undefined && targetIter === this._cachedIter)
		const matchesHash = !targetHash || (this._cachedHash !== undefined && targetHash.toLowerCase() === this._cachedHash.toLowerCase())
		const matchesKdf = this._cachedKdf !== undefined && kdf === this._cachedKdf.toLowerCase()

		const matchesSalt = !saltOverride || (this._cachedSalt !== undefined && saltOverride === this._cachedSalt)

		if (this._cachedKey && matchesSalt && !options?.kdfSalt && matchesKdf && matchesIter && matchesHash) {
			if (this._cachedKeyId === currentKeyId) {
				return { key: this._cachedKey, salt: this._cachedSalt, kdf: this._cachedKdf, iter: this._cachedIter }
			}
		}

		if (!saltOverride && !options?.kdfSalt) {
			const cached = this._keyringCache.get(currentKeyId)
			if (cached) {
				const cMatchesKdf = !cached.kdf || cached.kdf.toLowerCase() === kdf
				const cMatchesIter = !targetIter || cached.iter === targetIter
				if (cMatchesKdf && cMatchesIter) {
					return cached
				}
			}
		}

		const s = saltOverride || options?.kdfSalt
		let compoundKey = ''
		if (s) {
			const saltBytes = CKeyManager.resolveSalt(s as any)
			const saltKey = Buffer.from(saltBytes.buffer, saltBytes.byteOffset, saltBytes.byteLength).toString('base64')
			const rawIter = iterationsOverride || options?.kdfIterations || this._kdfOptions?.iterations || 310_000
			const maxAllowed = options?.maxAllowedIterations ?? this._maxAllowedIterations ?? DEFAULT_MAX_ALLOWED_ITERATIONS
			if (rawIter > maxAllowed) {
				throw new Error(`[CNodeCryptoEncryptionProvider] ERR_EXCESSIVE_KDF_ITERATIONS: PBKDF2 iterations (${rawIter}) exceed maximum allowed ceiling of ${maxAllowed}.`)
			}
			const iterations = Math.min(Math.max(rawIter, 1000), maxAllowed)
			const hash = (options?.kdfHash || this._kdfOptions?.hash || 'SHA-256').toLowerCase().replace('-', '')
			compoundKey = `${currentKeyId}:${kdf}:${iterations}:${hash}:${saltKey}`

			const cached = this._decryptSaltCache.get(compoundKey)
			if (cached) {
				this._decryptSaltCache.delete(compoundKey)
				this._decryptSaltCache.set(compoundKey, cached)
				return cached
			}
		}

		let res: { key: Buffer; salt?: string; kdf?: string; iter?: number }

		if (kdf === 'pbkdf2') {
			const effectiveSalt = saltOverride || options?.kdfSalt || this._kdfOptions?.salt
			const saltBytes = CKeyManager.resolveSalt(effectiveSalt as any)
			const saltBuf = Buffer.from(saltBytes.buffer, saltBytes.byteOffset, saltBytes.byteLength)

			const rawIter = iterationsOverride || options?.kdfIterations || this._kdfOptions?.iterations || 310_000
			const maxAllowed = options?.maxAllowedIterations ?? this._maxAllowedIterations ?? DEFAULT_MAX_ALLOWED_ITERATIONS
			if (rawIter > maxAllowed) {
				throw new Error(`[CNodeCryptoEncryptionProvider] ERR_EXCESSIVE_KDF_ITERATIONS: PBKDF2 iterations (${rawIter}) exceed maximum allowed ceiling of ${maxAllowed}.`)
			}
			const iterations = Math.min(Math.max(rawIter, 1000), maxAllowed)
			if (compoundKey) {
				claimSaltDerivationSlotSync(options, compoundKey)
			}
			const hash = (options?.kdfHash || this._kdfOptions?.hash || 'SHA-256').toLowerCase().replace('-', '')
			const key = crypto.pbkdf2Sync(passphrase, saltBuf, iterations, 32, hash)

			res = {
				key,
				salt: saltBuf.toString('base64'),
				kdf: 'PBKDF2',
				iter: iterations
			}

			if (!saltOverride && !options?.kdfSalt) {
				this._keyringCache.set(currentKeyId, res)
				if (!keyProvider || keyProvider === this.defaultKey) {
					this._cachedKey = key
					this._cachedSalt = saltBuf.toString('base64')
					this._cachedKdf = 'PBKDF2'
					this._cachedIter = iterations
					this._cachedHash = options?.kdfHash || this._kdfOptions?.hash || 'SHA-256'
					this._cachedKeyId = currentKeyId
				}
			}
		} else if (kdf === 'hkdf') {
			if (typeof raw === 'string') {
				console.warn(
					'[CNodeCryptoEncryptionProvider] ADVISORY: HKDF is designed for high-entropy input key material (IKM), ' +
					'not low-entropy human passphrases. Use "pbkdf2" for password-derived encryption.'
				)
			}
			const effectiveSalt = saltOverride || options?.kdfSalt || this._kdfOptions?.salt
			const saltBytes = CKeyManager.resolveSalt(effectiveSalt as any)
			const saltBuf = Buffer.from(saltBytes.buffer, saltBytes.byteOffset, saltBytes.byteLength)

			const hash = (options?.kdfHash || this._kdfOptions?.hash || 'SHA-256').toLowerCase().replace('-', '')
			const info = this.resolveInfoBuffer(options?.info || this._kdfOptions?.info)
			const key = Buffer.from(crypto.hkdfSync(hash, passphrase, saltBuf, info, 32))

			res = {
				key,
				salt: saltBuf.toString('base64'),
				kdf: 'HKDF'
			}

			if (!saltOverride && !options?.kdfSalt) {
				this._keyringCache.set(currentKeyId, res)
				if (!keyProvider || keyProvider === this.defaultKey) {
					this._cachedKey = key
					this._cachedSalt = saltBuf.toString('base64')
					this._cachedKdf = 'HKDF'
					this._cachedHash = options?.kdfHash || this._kdfOptions?.hash || 'SHA-256'
					this._cachedKeyId = currentKeyId
				}
			}
		} else {
			// 'none': SHA-256 digest (Decryption-only legacy path with allowInsecureKdf: true)
			if ((!keyProvider || keyProvider === this.defaultKey) && this._cachedKey && this._cachedKdf === 'none' && this._cachedKeyId === currentKeyId) {
				return { key: this._cachedKey, kdf: 'none' }
			}

			const key = crypto.createHash('sha256').update(passphrase, 'utf8').digest()
			res = { key, kdf: 'none' }
			this._keyringCache.set(currentKeyId, res)
			if (!keyProvider || keyProvider === this.defaultKey) {
				this._cachedKey = key
				this._cachedKdf = 'none'
				this._cachedKeyId = currentKeyId
			}
		}

		if (compoundKey) {
			if (this._decryptSaltCache.size >= 100) {
				const oldest = this._decryptSaltCache.keys().next().value
				if (oldest !== undefined) {
					const oldEntry = this._decryptSaltCache.get(oldest)
					if (oldEntry && !this.isKeyRetained(oldEntry.key)) {
						oldEntry.key.fill(0)
					}
					this._decryptSaltCache.delete(oldest)
				}
			}
			this._decryptSaltCache.set(compoundKey, res)
		}

		return res
	}

	private async deriveKeyAsync(
		keyProvider?: TKeyProvider | IKeyPair | any,
		kdfOverride?: 'none' | 'pbkdf2' | 'hkdf',
		saltOverride?: string | Uint8Array | ArrayBuffer,
		options?: IEncryptionContext,
		iterationsOverride?: number,
		isEncrypt: boolean = false
	): Promise<{ key: Buffer; salt?: string; kdf?: string; iter?: number }> {
		const raw = await this.resolveRawKeyAsync(keyProvider)
		const currentKeyId = getSafeKeyIdentifier(raw)
		if (Buffer.isBuffer(raw)) {
			if (raw.length === 32) {
				const cached = this._keyringCache.get(currentKeyId)
				if (cached) return cached
				const res = { key: Buffer.from(raw), kdf: 'raw' }
				this._keyringCache.set(currentKeyId, res)
				if (!keyProvider || keyProvider === this.defaultKey) {
					this._cachedKey = res.key
					this._cachedKdf = 'raw'
					this._cachedKeyId = currentKeyId
				}
				return res
			}
			throw new Error(
				`[CNodeCryptoEncryptionProvider] AES-GCM-256 requires a 32-byte key. Received a Buffer of ${raw.length} bytes. Provide exactly 32 bytes or a string passphrase.`
			)
		}

		const passphrase = raw as string
		const kdf = (kdfOverride || options?.kdf || this._defaultKdf || 'pbkdf2').toLowerCase() as 'none' | 'pbkdf2' | 'hkdf'
		this._assertKdfAllowed(kdf, isEncrypt, options)
		if (kdf === 'none') {
			console.warn(
				'[CNodeCryptoEncryptionProvider] WARNING: Decrypting a legacy envelope with no KDF ' +
				'(raw SHA-256 key derivation). This is cryptographically weak. Migrate to pbkdf2 or hkdf.'
			)
		}

		// Fast path: reuse pre-warmed / cached key if parameters match
		const targetIter = iterationsOverride || options?.kdfIterations
		const targetHash = options?.kdfHash
		const matchesIter = !targetIter || (this._cachedIter !== undefined && targetIter === this._cachedIter)
		const matchesHash = !targetHash || (this._cachedHash !== undefined && targetHash.toLowerCase() === this._cachedHash.toLowerCase())
		const matchesKdf = this._cachedKdf !== undefined && kdf === this._cachedKdf.toLowerCase()

		const matchesSalt = !saltOverride || (this._cachedSalt !== undefined && saltOverride === this._cachedSalt)

		if (this._cachedKey && matchesSalt && !options?.kdfSalt && matchesKdf && matchesIter && matchesHash) {
			if (this._cachedKeyId === currentKeyId) {
				return { key: this._cachedKey, salt: this._cachedSalt, kdf: this._cachedKdf, iter: this._cachedIter }
			}
		}

		if (!saltOverride && !options?.kdfSalt) {
			const cached = this._keyringCache.get(currentKeyId)
			if (cached) {
				const cMatchesKdf = !cached.kdf || cached.kdf.toLowerCase() === kdf
				const cMatchesIter = !targetIter || cached.iter === targetIter
				if (cMatchesKdf && cMatchesIter) {
					return cached
				}
			}
		}

		const s = saltOverride || options?.kdfSalt
		let compoundKey = ''
		if (s) {
			const saltBytes = CKeyManager.resolveSalt(s as any)
			const saltKey = Buffer.from(saltBytes.buffer, saltBytes.byteOffset, saltBytes.byteLength).toString('base64')
			const rawIter = iterationsOverride || options?.kdfIterations || this._kdfOptions?.iterations || 310_000
			const maxAllowed = options?.maxAllowedIterations ?? this._maxAllowedIterations ?? DEFAULT_MAX_ALLOWED_ITERATIONS
			if (rawIter > maxAllowed) {
				throw new Error(`[CNodeCryptoEncryptionProvider] ERR_EXCESSIVE_KDF_ITERATIONS: PBKDF2 iterations (${rawIter}) exceed maximum allowed ceiling of ${maxAllowed}.`)
			}
			const iterations = Math.min(Math.max(rawIter, 1000), maxAllowed)
			const hash = (options?.kdfHash || this._kdfOptions?.hash || 'SHA-256').toLowerCase().replace('-', '')
			compoundKey = `${currentKeyId}:${kdf}:${iterations}:${hash}:${saltKey}`

			const cached = this._decryptSaltCache.get(compoundKey)
			if (cached) {
				this._decryptSaltCache.delete(compoundKey)
				this._decryptSaltCache.set(compoundKey, cached)
				return cached
			}

			const inFlight = this._inFlightSaltDerivations.get(compoundKey)
			if (inFlight) {
				return await inFlight
			}
		}

		const executeDerivation = async (): Promise<{ key: Buffer; salt?: string; kdf?: string; iter?: number }> => {
			if (kdf === 'pbkdf2') {
				const effectiveSalt = saltOverride || options?.kdfSalt || this._kdfOptions?.salt
				const saltBytes = CKeyManager.resolveSalt(effectiveSalt as any)
				const saltBuf = Buffer.from(saltBytes.buffer, saltBytes.byteOffset, saltBytes.byteLength)

				const rawIter = iterationsOverride || options?.kdfIterations || this._kdfOptions?.iterations || 310_000
				const maxAllowed = options?.maxAllowedIterations ?? this._maxAllowedIterations ?? DEFAULT_MAX_ALLOWED_ITERATIONS
				if (rawIter > maxAllowed) {
					throw new Error(`[CNodeCryptoEncryptionProvider] ERR_EXCESSIVE_KDF_ITERATIONS: PBKDF2 iterations (${rawIter}) exceed maximum allowed ceiling of ${maxAllowed}.`)
				}
				const iterations = Math.min(Math.max(rawIter, 1000), maxAllowed)
				const hash = (options?.kdfHash || this._kdfOptions?.hash || 'SHA-256').toLowerCase().replace('-', '')
				const key = await new Promise<Buffer>((resolve, reject) => {
					crypto.pbkdf2(passphrase, saltBuf, iterations, 32, hash, (err, derived) => {
						if (err) reject(err)
						else resolve(derived)
					})
				})

				const res = {
					key,
					salt: saltBuf.toString('base64'),
					kdf: 'PBKDF2',
					iter: iterations
				}

				if (!saltOverride && !options?.kdfSalt) {
					this._keyringCache.set(currentKeyId, res)
					if (!keyProvider || keyProvider === this.defaultKey) {
						this._cachedKey = key
						this._cachedSalt = saltBuf.toString('base64')
						this._cachedKdf = 'PBKDF2'
						this._cachedIter = iterations
						this._cachedHash = options?.kdfHash || this._kdfOptions?.hash || 'SHA-256'
						this._cachedKeyId = currentKeyId
					}
				}

				return res
			}

			if (kdf === 'hkdf') {
				if (typeof raw === 'string') {
					console.warn(
						'[CNodeCryptoEncryptionProvider] ADVISORY: HKDF is designed for high-entropy input key material (IKM), ' +
						'not low-entropy human passphrases. Use "pbkdf2" for password-derived encryption.'
					)
				}
				const effectiveSalt = saltOverride || options?.kdfSalt || this._kdfOptions?.salt
				const saltBytes = CKeyManager.resolveSalt(effectiveSalt as any)
				const saltBuf = Buffer.from(saltBytes.buffer, saltBytes.byteOffset, saltBytes.byteLength)

				const hash = (options?.kdfHash || this._kdfOptions?.hash || 'SHA-256').toLowerCase().replace('-', '')
				const info = this.resolveInfoBuffer(options?.info || this._kdfOptions?.info)
				const key = await new Promise<Buffer>((resolve, reject) => {
					crypto.hkdf(hash, passphrase, saltBuf, info, 32, (err, derived) => {
						if (err) reject(err)
						else resolve(Buffer.from(derived))
					})
				})

				const res = {
					key,
					salt: saltBuf.toString('base64'),
					kdf: 'HKDF'
				}

				if (!saltOverride && !options?.kdfSalt) {
					this._keyringCache.set(currentKeyId, res)
					if (!keyProvider || keyProvider === this.defaultKey) {
						this._cachedKey = key
						this._cachedSalt = saltBuf.toString('base64')
						this._cachedKdf = 'HKDF'
						this._cachedHash = options?.kdfHash || this._kdfOptions?.hash || 'SHA-256'
						this._cachedKeyId = currentKeyId
					}
				}

				return res
			}

			// 'none': SHA-256 digest (Decryption-only legacy path with allowInsecureKdf: true)
			if ((!keyProvider || keyProvider === this.defaultKey) && this._cachedKey && this._cachedKdf === 'none' && this._cachedKeyId === currentKeyId) {
				return { key: this._cachedKey, kdf: 'none' }
			}

			const key = crypto.createHash('sha256').update(passphrase, 'utf8').digest()
			const res = { key, kdf: 'none' }
			this._keyringCache.set(currentKeyId, res)
			if (!keyProvider || keyProvider === this.defaultKey) {
				this._cachedKey = key
				this._cachedKdf = 'none'
				this._cachedKeyId = currentKeyId
			}
			return res
		}

		if (compoundKey) {
			const inFlightPromise = (kdf === 'pbkdf2')
				? acquireSaltDerivationSlot(options, compoundKey, executeDerivation)
				: executeDerivation()
			this._inFlightSaltDerivations.set(compoundKey, inFlightPromise)
			try {
				const res = await inFlightPromise
				if (this._decryptSaltCache.size >= 100) {
					const oldest = this._decryptSaltCache.keys().next().value
					if (oldest !== undefined) {
						const oldEntry = this._decryptSaltCache.get(oldest)
						if (oldEntry && !this.isKeyRetained(oldEntry.key)) {
							oldEntry.key.fill(0)
						}
						this._decryptSaltCache.delete(oldest)
					}
				}
				this._decryptSaltCache.set(compoundKey, res)
				return res
			} finally {
				this._inFlightSaltDerivations.delete(compoundKey)
			}
		}

		return await executeDerivation()
	}

	static override isEncrypted(payload: any): boolean {
		if (!payload || typeof payload !== 'object') return false
		return payload.__encrypted === true && typeof payload.ciphertext === 'string' && typeof payload.iv === 'string'
	}

	override isEncrypted(payload: any): boolean {
		return CNodeCryptoEncryptionProvider.isEncrypted(payload)
	}

	// ── Synchronous Methods ──────────────────────────────────────────────────

	// ── Value-Level Cryptographic Methods ────────────────────────────────────

	/**
	 * Synchronously encrypts a single value into an AES-GCM envelope using Node.js crypto.
	 */
	encryptValueSync(data: any, options?: IEncryptionContext): IEncryptedPayload {
		const { key, salt, kdf, iter } = this.deriveKeySync(
			options?.key,
			options?.kdf as any,
			options?.kdfSalt,
			options,
			undefined,
			true
		)

		try {
			const jsonString = JSON.stringify(data)
			const iv = CNodeCryptoEncryptionProvider.randomBytes(12)

			const cipher = crypto.createCipheriv('aes-256-gcm', key, iv)
			const aad = this._resolveEffectiveAad(options, false)
			let hasAad = false
			if (aad) {
				const aadBuffer = Buffer.isBuffer(aad) ? aad : Buffer.from(typeof aad === 'string' ? aad : new Uint8Array(aad))
				if (aadBuffer.length > 0) {
					cipher.setAAD(aadBuffer)
					hasAad = true
				}
			}
			const encryptedBuffer = Buffer.concat([
				cipher.update(jsonString, 'utf8'),
				cipher.final()
			])
			const authTag = cipher.getAuthTag()
			const combinedCiphertext = Buffer.concat([encryptedBuffer, authTag])

			const kid = options?.kid || options?.keyId || this.activeKid || this._configuredKid

			return {
				__encrypted: true,
				ciphertext: combinedCiphertext.toString('base64'),
				iv: iv.toString('base64'),
				alg: 'AES-GCM',
				...(salt ? { salt } : {}),
				...(kdf && kdf !== 'none' && kdf !== 'raw' ? { kdf } : {}),
				...(iter ? { iter } : {}),
				...(kid ? { kid } : {}),
				...(hasAad ? { aad: true } : {})
			}
		} finally {
			if (!this.isKeyRetained(key)) {
				key.fill(0)
			}
		}
	}

	private decryptCiphertextWithKey(payload: IEncryptedPayload, key: Buffer, options?: IEncryptionContext): any {
		const iv = Buffer.from(payload.iv!, 'base64')
		const fullCiphertext = Buffer.from(payload.ciphertext, 'base64')

		let ciphertext: Buffer
		let authTag: Buffer

		if (payload.tag) {
			ciphertext = fullCiphertext
			authTag = Buffer.from(payload.tag, 'base64')
			if (authTag.length !== 16) {
				throw new Error('[CNodeCryptoEncryptionProvider] Authentication tag must be exactly 16 bytes for AES-256-GCM')
			}
		} else {
			if (fullCiphertext.length < 16) {
				throw new Error('Ciphertext too short to contain authentication tag')
			}
			ciphertext = fullCiphertext.subarray(0, fullCiphertext.length - 16)
			authTag = fullCiphertext.subarray(fullCiphertext.length - 16)
		}

		const decipher = CNodeCryptoEncryptionProvider.createDecipheriv('aes-256-gcm', key, iv, { authTagLength: 16 })
		decipher.setAuthTag(authTag)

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
				throw new Error('[CNodeCryptoEncryptionProvider] ERR_STRICT_AAD_VIOLATION: Envelope explicitly specifies aad=false but AAD is required under strict mode.')
			}
			if (!aad) {
				throw new Error('[CNodeCryptoEncryptionProvider] ERR_STRICT_AAD_VIOLATION: Expected Authenticated Additional Data (AAD) is missing under strict mode.')
			}
		}

		if (payload.aad === true && !aad) {
			const prefix = options?.strict ? '[CNodeCryptoEncryptionProvider] ERR_STRICT_AAD_VIOLATION:' : '[CNodeCryptoEncryptionProvider]'
			throw new Error(`${prefix} Payload requires Authenticated Additional Data (AAD) for decryption, but none was provided.`)
		}

		const shouldApplyAad = payload.aad === true || (payload.aad !== false && (options?.strict || options?.bindRequestContextAad === true || options?.aad !== undefined || Boolean(aad)))
		if (shouldApplyAad && aad) {
			const aadBuffer = Buffer.isBuffer(aad) ? aad : Buffer.from(typeof aad === 'string' ? aad : new Uint8Array(aad))
			if (aadBuffer.length > 0) {
				decipher.setAAD(aadBuffer)
				hasAad = true
			}
		}

		let decrypted: Buffer
		try {
			decrypted = Buffer.concat([
				decipher.update(ciphertext),
				decipher.final()
			])
		} catch (firstErr: any) {
			// Backwards-compatible fallback for legacy unbound envelopes lacking request context AAD
			if (!payload.aad && hasAad && !options?.strict) {
				try {
					const fallbackDecipher = CNodeCryptoEncryptionProvider.createDecipheriv('aes-256-gcm', key, iv, { authTagLength: 16 })
					fallbackDecipher.setAuthTag(authTag)
					decrypted = Buffer.concat([
						fallbackDecipher.update(ciphertext),
						fallbackDecipher.final()
					])
				} catch {
					throw firstErr
				}
			} else {
				throw firstErr
			}
		}

		try {
			const jsonString = decrypted.toString('utf8')
			return JSON.parse(jsonString)
		} finally {
			decrypted.fill(0)
		}
	}

	/**
	 * Synchronously decrypts a single AES-GCM envelope back into its plaintext.
	 */
	decryptValueSync(payload: IEncryptedPayload, options?: IEncryptionContext): any {
		const metaErr = this._validateEnvelopeMetadata(payload, options)
		if (metaErr) throw metaErr

		if (payload.alg && payload.alg !== 'AES-GCM') {
			throw new Error(`[CNodeCryptoEncryptionProvider] Unsupported or mismatched algorithm: expected 'AES-GCM', got '${payload.alg}'`)
		}

		const maxAllowed = options?.maxAllowedIterations ?? this._maxAllowedIterations ?? DEFAULT_MAX_ALLOWED_ITERATIONS
		if (typeof payload.iter === 'number' && payload.iter > maxAllowed) {
			throw new Error(`[CNodeCryptoEncryptionProvider] ERR_EXCESSIVE_KDF_ITERATIONS: PBKDF2 iterations (${payload.iter}) exceed maximum allowed ceiling of ${maxAllowed}.`)
		}

		const kdfFromEnvelope = payload.kdf ? (payload.kdf.toLowerCase() as 'pbkdf2' | 'hkdf' | 'none') : 'none'
		const saltBytes = payload.salt ? CKeyManager.fromBase64(payload.salt) : undefined
		const { key } = this.deriveKeySync(
			options?.key,
			kdfFromEnvelope,
			saltBytes,
			options,
			payload.iter
		)

		try {
			return this.decryptCiphertextWithKey(payload, key, options)
		} catch (err: any) {
			if (err instanceof SyntaxError) throw err
			throw new Error(`[CNodeCryptoEncryptionProvider] Decryption failed: ${err?.message || 'Authentication tag mismatch or corrupted ciphertext'}`)
		} finally {
			if (!this.isKeyRetained(key)) {
				key.fill(0)
			}
		}
	}

	// ── Synchronous Methods ──────────────────────────────────────────────────

	encryptSync(data: any, options?: IEncryptionContext): any {
		if (data === undefined || data === null) return data
		if (this.isEncrypted(data)) return data

		options = this._resolveOutboundKeyringOptions(options)

		if (Array.isArray(data)) {
			if ((options?.fields && options.fields.length > 0) || options?.valueEncryption === true) {
				return data.map(item => this.encryptSync(item, options))
			}
			return this.encryptValueSync(data, options)
		}

		if (typeof data === 'object' && !(data instanceof Uint8Array) && !(data instanceof ArrayBuffer) && !Buffer.isBuffer(data)) {
			if (options?.fields && options.fields.length > 0) {
				const fieldsToEncrypt = options.fields.filter(
					field => Object.prototype.hasOwnProperty.call(data, field) &&
						data[field] !== undefined &&
						data[field] !== null &&
						!this.isEncrypted(data[field])
				)
				if (fieldsToEncrypt.length === 0) return { ...data }
				const result = { ...data }
				for (const field of fieldsToEncrypt) {
					const fieldOptions = this._bindFieldAad(data, field, options)
					safeSetProperty(result, field, this.encryptValueSync(result[field], fieldOptions))
				}
				return result
			}

			if (options?.valueEncryption === true) {
				const result: Record<string, any> = { ...data }
				for (const key of Object.keys(result)) {
					if (result[key] !== undefined && result[key] !== null && !this.isEncrypted(result[key])) {
						const fieldOptions = this._bindFieldAad(data, key, options)
						safeSetProperty(result, key, this.encryptValueSync(result[key], fieldOptions))
					}
				}
				return result
			}
		}

		return this.encryptValueSync(data, options)
	}

	private _decryptRowSync(item: any, options?: IEncryptionContext, rowIndex?: number): any {
		if (item === undefined || item === null) return item

		if (this.isEncrypted(item)) {
			const envelopeKey = this._resolveDecryptionKeyForEnvelope(item, options)
			const envelopeOptions = envelopeKey !== options?.key ? { ...options, key: envelopeKey } : options
			const metaErr = this._validateEnvelopeMetadata(item, envelopeOptions)
			if (metaErr) {
				return this._handleDecryptError(metaErr, item, '', item, rowIndex, envelopeOptions)
			}
			try {
				return this.decryptValueSync(item, envelopeOptions)
			} catch (err: any) {
				return this._handleDecryptError(err, item, '', item, rowIndex, envelopeOptions)
			}
		}

		if (typeof item === 'object' && !(item instanceof Uint8Array) && !(item instanceof ArrayBuffer) && !Buffer.isBuffer(item)) {
			const proto = Object.getPrototypeOf(item)
			const result: Record<string, any> = proto && proto !== Object.prototype
				? Object.assign(Object.create(proto), item)
				: { ...item }

			const targetKeys = (options?.fields && options.fields.length > 0)
				? options.fields.filter(f => Object.prototype.hasOwnProperty.call(result, f))
				: Object.keys(result)

			const strictViolationKeys = this._resolveStrictViolationKeys(result, targetKeys, options)

			let mutated = false

			for (const key of strictViolationKeys) {
				const err = new Error(`[CNodeCryptoEncryptionProvider] Strict decryption violation: field '${key}' contains unencrypted plaintext.`)
				const fallbackVal = this._handleDecryptError(err, result, key, item[key], rowIndex, options)
				safeSetProperty(result, key, fallbackVal)
				mutated = true
			}

			const keyCache = new Map<string, Buffer>()
			try {
				for (const key of targetKeys) {
					if (this.isEncrypted(result[key])) {
						const fieldPayload = result[key]
						const envelopeKey = this._resolveDecryptionKeyForEnvelope(fieldPayload, options)
						const boundOptions = this._bindFieldAad(item, key, { ...options, key: envelopeKey })
						const metaErr = this._validateEnvelopeMetadata(fieldPayload, boundOptions)
						if (metaErr) {
							const fallbackVal = this._handleDecryptError(metaErr, result, key, fieldPayload, rowIndex, boundOptions)
							safeSetProperty(result, key, fallbackVal)
							mutated = true
							continue
						}

						try {
							const salt = fieldPayload.salt || '__no_salt__'
							const memoKey = `${salt}:${fieldPayload.kid || ''}`
							let derivedKey = keyCache.get(memoKey)
							if (!derivedKey) {
								const kdfFromEnvelope = fieldPayload.kdf ? (fieldPayload.kdf.toLowerCase() as 'pbkdf2' | 'hkdf' | 'none') : 'none'
								const derived = this.deriveKeySync(
									envelopeKey,
									kdfFromEnvelope,
									fieldPayload.salt ? CKeyManager.fromBase64(fieldPayload.salt) : undefined,
									boundOptions,
									fieldPayload.iter
								)
								derivedKey = derived.key
								keyCache.set(memoKey, derivedKey)
							}

							const hasBoundAad = boundOptions.aad !== options?.aad
							let decryptedVal: any
							try {
								decryptedVal = this.decryptCiphertextWithKey(fieldPayload, derivedKey, boundOptions)
							} catch (err: any) {
								if (!options?.strict && options?.bindRequestContextAad === true && (options?.url || options?.method) && isAuthOrDecryptionError(err)) {
									const legacyReqPart = `|req:${(options.method || 'POST').toUpperCase()}:${options.url || ''}`
									const legacyOptions = { ...boundOptions, aad: `${boundOptions.aad}`.replace(`|field:${key}`, `${legacyReqPart}|field:${key}`) }
									try {
										decryptedVal = this.decryptCiphertextWithKey(fieldPayload, derivedKey, legacyOptions)
									} catch {
										// continue to base fallback
									}
								}
								if (decryptedVal === undefined) {
									const canFallback = !options?.strict && hasBoundAad && (!options?.aadFields || options.aadFields.length === 0) && typeof options?.aad !== 'function'
									if (canFallback && isAuthOrDecryptionError(err)) {
										try {
											decryptedVal = this.decryptCiphertextWithKey(fieldPayload, derivedKey, { ...options, key: envelopeKey })
										} catch (fallbackErr) {
											throw fallbackErr
										}
									} else {
										throw err
									}
								}
							}
							safeSetProperty(result, key, decryptedVal)
							mutated = true
						} catch (err: any) {
							const fallbackVal = this._handleDecryptError(err, result, key, fieldPayload, rowIndex, boundOptions)
							safeSetProperty(result, key, fallbackVal)
							mutated = true
						}
					}
				}
				return mutated ? result : item
			} finally {
				for (const k of keyCache.values()) {
					if (!this.isKeyRetained(k)) {
						k.fill(0)
					}
				}
				keyCache.clear()
			}
		}

		return item
	}

	decryptSync(payload: any, options?: IEncryptionContext): any {
		if (payload === undefined || payload === null) return payload
		options = attachSaltDerivationBudget(options, this.maxSaltDerivations)

		if (Array.isArray(payload)) {
			return payload.map((item, index) => this._decryptRowSync(item, options, index))
		}

		return this._decryptRowSync(payload, options, undefined)
	}

	encryptFieldsSync(data: any, fields: string[]): any {
		return this.encryptSync(data, { fields })
	}

	decryptFieldsSync(data: any, fields: string[], options?: IEncryptionContext): any {
		return this.decryptSync(data, { ...options, fields })
	}

	async encryptFields(data: any, fields: string[]): Promise<any> {
		return this.encrypt(data, { fields })
	}

	async decryptFields(data: any, fields: string[], options?: IEncryptionContext): Promise<any> {
		return this.decrypt(data, { ...options, fields })
	}

	// ── Asynchronous Methods (IEncryptionProvider contract) ──────────────────

	async encryptValue(data: any, options?: IEncryptionContext): Promise<IEncryptedPayload> {
		const { key, salt, kdf, iter } = await this.deriveKeyAsync(
			options?.key,
			options?.kdf as any,
			options?.kdfSalt,
			options,
			undefined,
			true
		)
		try {
			const jsonString = JSON.stringify(data)
			const iv = CNodeCryptoEncryptionProvider.randomBytes(12)
			const cipher = crypto.createCipheriv('aes-256-gcm', key, iv)
			const aad = this._resolveEffectiveAad(options, false)
			let hasAad = false
			if (aad) {
				const aadBuffer = Buffer.isBuffer(aad) ? aad : Buffer.from(typeof aad === 'string' ? aad : new Uint8Array(aad))
				if (aadBuffer.length > 0) {
					cipher.setAAD(aadBuffer)
					hasAad = true
				}
			}
			const ciphertext = Buffer.concat([
				cipher.update(jsonString, 'utf8'),
				cipher.final()
			])
			const authTag = cipher.getAuthTag()
			const combined = Buffer.concat([ciphertext, authTag])

			const kid = options?.kid || options?.keyId || this.activeKid || this._configuredKid

			return {
				__encrypted: true,
				ciphertext: combined.toString('base64'),
				iv: iv.toString('base64'),
				alg: 'AES-GCM',
				...(salt ? { salt } : {}),
				...(kdf && kdf !== 'none' && kdf !== 'raw' ? { kdf } : {}),
				...(iter ? { iter } : {}),
				...(kid ? { kid } : {}),
				...(hasAad ? { aad: true } : {})
			}
		} finally {
			if (!this.isKeyRetained(key)) {
				key.fill(0)
			}
		}
	}

	async decryptValue(payload: IEncryptedPayload, options?: IEncryptionContext): Promise<any> {
		const metaErr = this._validateEnvelopeMetadata(payload, options)
		if (metaErr) throw metaErr

		if (payload.alg && payload.alg !== 'AES-GCM') {
			throw new Error(`[CNodeCryptoEncryptionProvider] Unsupported or mismatched algorithm: expected 'AES-GCM', got '${payload.alg}'`)
		}

		const maxAllowed = options?.maxAllowedIterations ?? this._maxAllowedIterations ?? DEFAULT_MAX_ALLOWED_ITERATIONS
		if (typeof payload.iter === 'number' && payload.iter > maxAllowed) {
			throw new Error(`[CNodeCryptoEncryptionProvider] ERR_EXCESSIVE_KDF_ITERATIONS: PBKDF2 iterations (${payload.iter}) exceed maximum allowed ceiling of ${maxAllowed}.`)
		}

		const kdfFromEnvelope = payload.kdf ? (payload.kdf.toLowerCase() as 'pbkdf2' | 'hkdf' | 'none') : 'none'
		const saltBytes = payload.salt ? CKeyManager.fromBase64(payload.salt) : undefined
		const { key } = await this.deriveKeyAsync(
			options?.key,
			kdfFromEnvelope,
			saltBytes,
			options,
			payload.iter
		)

		try {
			return this.decryptCiphertextWithKey(payload, key, options)
		} catch (err: any) {
			if (err instanceof SyntaxError) throw err
			throw new Error(`[CNodeCryptoEncryptionProvider] Decryption failed: ${err?.message || 'Authentication tag mismatch or corrupted ciphertext'}`)
		} finally {
			if (!this.isKeyRetained(key)) {
				key.fill(0)
			}
		}
	}

	private async _decryptRowAsync(item: any, options?: IEncryptionContext, rowIndex?: number): Promise<any> {
		if (item === undefined || item === null) return item

		if (this.isEncrypted(item)) {
			const envelopeKey = this._resolveDecryptionKeyForEnvelope(item, options)
			const envelopeOptions = envelopeKey !== options?.key ? { ...options, key: envelopeKey } : options
			const metaErr = this._validateEnvelopeMetadata(item, envelopeOptions)
			if (metaErr) {
				return this._handleDecryptError(metaErr, item, '', item, rowIndex, envelopeOptions)
			}
			try {
				return await this.decryptValue(item, envelopeOptions)
			} catch (err: any) {
				return this._handleDecryptError(err, item, '', item, rowIndex, envelopeOptions)
			}
		}

		if (typeof item === 'object' && !(item instanceof Uint8Array) && !(item instanceof ArrayBuffer) && !Buffer.isBuffer(item)) {
			const proto = Object.getPrototypeOf(item)
			const result: Record<string, any> = proto && proto !== Object.prototype
				? Object.assign(Object.create(proto), item)
				: { ...item }

			const targetKeys = (options?.fields && options.fields.length > 0)
				? options.fields.filter(f => Object.prototype.hasOwnProperty.call(result, f))
				: Object.keys(result)

			const strictViolationKeys = this._resolveStrictViolationKeys(result, targetKeys, options)

			let mutated = false

			for (const key of strictViolationKeys) {
				const err = new Error(`[CNodeCryptoEncryptionProvider] Strict decryption violation: field '${key}' contains unencrypted plaintext.`)
				const fallbackVal = this._handleDecryptError(err, result, key, item[key], rowIndex, options)
				safeSetProperty(result, key, fallbackVal)
				mutated = true
			}

			const keyCache = new Map<string, Buffer>()
			try {
				for (const key of targetKeys) {
					if (this.isEncrypted(result[key])) {
						const fieldPayload = result[key]
						const envelopeKey = this._resolveDecryptionKeyForEnvelope(fieldPayload, options)
						const boundOptions = this._bindFieldAad(item, key, { ...options, key: envelopeKey })
						const metaErr = this._validateEnvelopeMetadata(fieldPayload, boundOptions)
						if (metaErr) {
							const fallbackVal = this._handleDecryptError(metaErr, result, key, fieldPayload, rowIndex, boundOptions)
							safeSetProperty(result, key, fallbackVal)
							mutated = true
							continue
						}

						try {
							const salt = fieldPayload.salt || '__no_salt__'
							const memoKey = `${salt}:${fieldPayload.kid || ''}`
							let derivedKey = keyCache.get(memoKey)
							if (!derivedKey) {
								const kdfFromEnvelope = fieldPayload.kdf ? (fieldPayload.kdf.toLowerCase() as 'pbkdf2' | 'hkdf' | 'none') : 'none'
								const derived = await this.deriveKeyAsync(
									envelopeKey,
									kdfFromEnvelope,
									fieldPayload.salt ? CKeyManager.fromBase64(fieldPayload.salt) : undefined,
									boundOptions,
									fieldPayload.iter
								)
								derivedKey = derived.key
								keyCache.set(memoKey, derivedKey)
							}

							const hasBoundAad = boundOptions.aad !== options?.aad
							let decryptedVal: any
							try {
								decryptedVal = this.decryptCiphertextWithKey(fieldPayload, derivedKey, boundOptions)
							} catch (err: any) {
								if (!options?.strict && options?.bindRequestContextAad === true && (options?.url || options?.method) && isAuthOrDecryptionError(err)) {
									const legacyReqPart = `|req:${(options.method || 'POST').toUpperCase()}:${options.url || ''}`
									const legacyOptions = { ...boundOptions, aad: `${boundOptions.aad}`.replace(`|field:${key}`, `${legacyReqPart}|field:${key}`) }
									try {
										decryptedVal = this.decryptCiphertextWithKey(fieldPayload, derivedKey, legacyOptions)
									} catch {
										// continue to base fallback
									}
								}
								if (decryptedVal === undefined) {
									const canFallback = !options?.strict && hasBoundAad && (!options?.aadFields || options.aadFields.length === 0) && typeof options?.aad !== 'function'
									if (canFallback && isAuthOrDecryptionError(err)) {
										try {
											decryptedVal = this.decryptCiphertextWithKey(fieldPayload, derivedKey, { ...options, key: envelopeKey })
										} catch (fallbackErr) {
											throw fallbackErr
										}
									} else {
										throw err
									}
								}
							}
							safeSetProperty(result, key, decryptedVal)
							mutated = true
						} catch (err: any) {
							const fallbackVal = this._handleDecryptError(err, result, key, fieldPayload, rowIndex, boundOptions)
							safeSetProperty(result, key, fallbackVal)
							mutated = true
						}
					}
				}
				return mutated ? result : item
			} finally {
				for (const k of keyCache.values()) {
					if (!this.isKeyRetained(k)) {
						k.fill(0)
					}
				}
				keyCache.clear()
			}
		}

		return item
	}

	override async decrypt(payload: any, options?: IEncryptionContext): Promise<any> {
		if (payload === undefined || payload === null) return payload
		options = attachSaltDerivationBudget(options, this.maxSaltDerivations)

		if (Array.isArray(payload)) {
			if (payload.length <= 100) {
				return Promise.all(payload.map((item, index) => this._decryptRowAsync(item, options, index)))
			}
			const batchSize = 1000
			const results = new Array(payload.length)
			for (let i = 0; i < payload.length; i += batchSize) {
				const end = Math.min(i + batchSize, payload.length)
				const chunk = payload.slice(i, end)
				const chunkRes = await Promise.all(chunk.map((item, localIdx) => this._decryptRowAsync(item, options, i + localIdx)))
				for (let j = 0; j < chunkRes.length; j++) {
					results[i + j] = chunkRes[j]
				}
				if (end < payload.length && (i > 0 && i % 5000 === 0)) {
					await new Promise(r => setTimeout(r, 0))
				}
			}
			return results
		}

		return this._decryptRowAsync(payload, options, undefined)
	}
}
