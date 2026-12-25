import type * as NodeCrypto from 'node:crypto'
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
import {
	AEncryptionProvider,
	type IDecryptBatchSession,
	type TDecryptedRecord,
	type TDefaultDecryptedValue,
	type TEncryptedRecord
} from './AEncryptionProvider'
import { CKeyManager } from './CKeyManager'
import {
	safeSetProperty,
	getSafeKeyIdentifier,
	getLruCacheEntry,
	setLruCacheEntry,
	DEFAULT_KEY_CACHE_MAX_SIZE,
	isAuthOrDecryptionError,
	assertValidKdfSalt,
	resolveAndValidatePbkdf2Iterations,
	attachSaltDerivationBudget,
	runWithSaltDerivationSlot,
	claimSaltDerivationSlotSync,
	lookupKeyringEntry
} from './cryptoUtils'
import {
	aadToBytes,
	buildFieldAadFallbackOptions,
	clonePreservingProto,
	decodeAndValidateAesGcmIv,
	hasArrayUnencryptedField,
	normalizeDecryptError,
	parseDecryptedJsonSafely,
	prepareRecordForDecrypt,
	resolveAadScheme,
	resolveDecryptionAadOrThrow,
	resolveRecordKeysToEncrypt,
	serializePlaintextToBytes
} from './encryptionHelpers'
import {
	getNodeCrypto,
	resolveInfoBuffer,
	sealNodeAesGcmEnvelope,
	unsealNodeAesGcmRaw,
	validateAndNormalizeNodeRawKey,
	type ICachedNodeKeyEntry
} from './nodeCryptoHelpers'

interface INodeKeyCacheEntry extends ICachedNodeKeyEntry {
	hash?: string
	infoKey?: string
}

interface INodeDecryptBatchSession extends IDecryptBatchSession {
	keyCache: Map<string, Promise<Buffer>>
	tempBuffers: Set<Buffer>
}

const crypto = new Proxy({} as typeof NodeCrypto, {
	get: (_target, prop) => Reflect.get(getNodeCrypto(), prop)
})

export type ICNodeCryptoOptions = IBaseEncryptionProviderOptions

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
export class CNodeCryptoEncryptionProvider extends AEncryptionProvider<ICachedNodeKeyEntry, Buffer> {
	static randomBytes(length: number): Buffer {
		return crypto.randomBytes(length)
	}

	static createDecipheriv(algorithm: string, key: NodeCrypto.CipherKey, iv: NodeCrypto.BinaryLike | null, options?: NodeCrypto.CipherCCMOptions): NodeCrypto.DecipherGCM {
		return (crypto.createDecipheriv as (algorithm: string, key: NodeCrypto.CipherKey, iv: NodeCrypto.BinaryLike | null, options?: NodeCrypto.CipherCCMOptions) => NodeCrypto.DecipherGCM)(algorithm, key, iv, options)
	}

	private _defaultKdf: TKdfStrategy = 'pbkdf2'
	private _maxAllowedIterations?: number
	private _kdfOptions?: IKDFOptions
	private _cachedKey?: Buffer

	protected override _getActiveDecryptionKey(): TKeyProvider | IKeyPair | undefined {
		return this._cachedKey
	}
	private _cachedSalt?: string
	private _cachedKdf?: string
	private _cachedIter?: number
	private _cachedHash?: string
	private _cachedInfoKey?: string
	private _cachedKeyId?: string
	private _keyringCache: Map<string, INodeKeyCacheEntry> = new Map()
	private _encryptSaltCache: Map<string, INodeKeyCacheEntry> = new Map()
	private _decryptSaltCache: Map<string, INodeKeyCacheEntry> = new Map()
	private _decryptKeyCache: Map<string, INodeKeyCacheEntry> = new Map()
	private _inFlightSaltDerivations: Map<string, Promise<INodeKeyCacheEntry>> = new Map()

	/** Static options-object constructor for `CNodeCryptoEncryptionProvider`. */
	static create(options: ICNodeCryptoOptions & { key?: TKeyProvider } = {}): CNodeCryptoEncryptionProvider {
		const { key, ...rest } = options
		return new CNodeCryptoEncryptionProvider(key, rest)
	}

	constructor(key?: TKeyProvider, options?: ICNodeCryptoOptions) {
		super(key, options)
		if (options) {
			if (options.maxAllowedIterations !== undefined) this._maxAllowedIterations = options.maxAllowedIterations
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

	private isKeyRetained(key: Buffer): boolean {
		if (key === this._cachedKey) return true
		for (const entry of this._keyringCache.values()) {
			if (entry.key === key) return true
		}
		for (const entry of this._encryptSaltCache.values()) {
			if (entry.key === key) return true
		}
		for (const entry of this._decryptSaltCache.values()) {
			if (entry.key === key) return true
		}
		for (const entry of this._decryptKeyCache.values()) {
			if (entry.key === key) return true
		}
		return false
	}

	private _wipeCachedBuffers(): void {
		if (this._cachedKey) {
			this._cachedKey.fill(0)
			this._cachedKey = undefined
		}
		for (const entry of this._keyringCache.values()) {
			entry.key.fill(0)
		}
		this._keyringCache.clear()
		for (const entry of this._encryptSaltCache.values()) {
			entry.key.fill(0)
		}
		this._encryptSaltCache.clear()
		for (const entry of this._decryptSaltCache.values()) {
			entry.key.fill(0)
		}
		this._decryptSaltCache.clear()
		for (const entry of this._decryptKeyCache.values()) {
			entry.key.fill(0)
		}
		this._decryptKeyCache.clear()
		this._inFlightSaltDerivations.clear()
		this._cachedSalt = undefined
		this._cachedKdf = undefined
		this._cachedIter = undefined
		this._cachedHash = undefined
		this._cachedInfoKey = undefined
		this._cachedKeyId = undefined
	}

	override setDefaultKey(key: TKeyProvider): void {
		super.setDefaultKey(key)
		this._wipeCachedBuffers()
	}

	override clearKeys(): void {
		super.clearKeys()
		this._wipeCachedBuffers()
	}

	override setKeyring(keys: Record<string, TKeyProvider | IKeyPair>, activeKid?: string): void {
		super.setKeyring(keys, activeKid)
		this._wipeCachedBuffers()
	}

	private _setPrimaryCached(res: INodeKeyCacheEntry, keyId: string, options?: IEncryptionContext): void {
		this._cachedKey = res.key
		this._cachedSalt = res.salt
		this._cachedKdf = res.kdf
		this._cachedIter = res.iter
		this._cachedHash = res.hash || (options?.kdfHash || this._kdfOptions?.hash || 'SHA-256').toLowerCase().replace('-', '')
		this._cachedInfoKey = res.infoKey
		this._cachedKeyId = keyId
	}

	private _setKeyringCached(key: string, entry: INodeKeyCacheEntry): void {
		setLruCacheEntry(this._keyringCache, key, entry, DEFAULT_KEY_CACHE_MAX_SIZE, (_evictedKey, evictedEntry) => {
			if (!this.isKeyRetained(evictedEntry.key)) {
				evictedEntry.key.fill(0)
			}
		})
	}

	private _setEncryptSaltCached(key: string, entry: INodeKeyCacheEntry): void {
		setLruCacheEntry(this._encryptSaltCache, key, entry, DEFAULT_KEY_CACHE_MAX_SIZE, (_evictedKey, evictedEntry) => {
			if (!this.isKeyRetained(evictedEntry.key)) {
				evictedEntry.key.fill(0)
			}
		})
	}

	private _setDecryptSaltCached(key: string, entry: INodeKeyCacheEntry): void {
		setLruCacheEntry(this._decryptSaltCache, key, entry, DEFAULT_KEY_CACHE_MAX_SIZE, (_evictedKey, evictedEntry) => {
			if (!this.isKeyRetained(evictedEntry.key)) {
				evictedEntry.key.fill(0)
			}
		})
	}

	private _setDecryptKeyCached(key: string, entry: INodeKeyCacheEntry): void {
		setLruCacheEntry(this._decryptKeyCache, key, entry, DEFAULT_KEY_CACHE_MAX_SIZE, (_evictedKey, evictedEntry) => {
			if (!this.isKeyRetained(evictedEntry.key)) {
				evictedEntry.key.fill(0)
			}
		})
	}

	override async warmupKey(options?: IEncryptionContext): Promise<void> {
		const effectiveKdf = (options?.kdf || this._defaultKdf || 'pbkdf2').toLowerCase()
		const isOutboundWarmup = effectiveKdf !== 'none'
		const effectiveKeys = options?.keys || this.keys
		if (effectiveKeys && Object.keys(effectiveKeys).length > 0) {
			const results = await Promise.all(
				Object.entries(effectiveKeys).map(async ([kid, keyProv]) => {
					const res = await this.deriveKeyAsync(keyProv, undefined, undefined, { ...options, key: keyProv, kid }, undefined, isOutboundWarmup)
					const raw = await this.resolveRawKeyAsync(keyProv)
					const keyId = getSafeKeyIdentifier(raw)
					if (isOutboundWarmup) {
						this._setKeyringCached(keyId, res)
						this._setKeyringCached(`kid:${kid}`, res)
					}
					return { kid, res }
				})
			)
			if (isOutboundWarmup) {
				const effectiveActiveKid = options?.activeKid || this.activeKid
				const primary = (effectiveActiveKid && results.find(r => r.kid === effectiveActiveKid)?.res) || results[0]?.res
				if (primary) {
					this._setPrimaryCached(primary, getSafeKeyIdentifier(await this.resolveRawKeyAsync(options?.key)), options)
				}
			}
			return
		}

		const res = await this.deriveKeyAsync(options?.key, undefined, undefined, options, undefined, isOutboundWarmup)
		if (isOutboundWarmup && !options?.key) {
			this._setPrimaryCached(res, getSafeKeyIdentifier(await this.resolveRawKeyAsync(options?.key)), options)
		}
	}

	warmupKeySync(options?: IEncryptionContext): void {
		const effectiveKdf = (options?.kdf || this._defaultKdf || 'pbkdf2').toLowerCase()
		const isOutboundWarmup = effectiveKdf !== 'none'
		const effectiveKeys = options?.keys || this.keys
		if (effectiveKeys && Object.keys(effectiveKeys).length > 0) {
			const results: { kid: string; res: INodeKeyCacheEntry }[] = []
			for (const [kid, keyProv] of Object.entries(effectiveKeys)) {
				const res = this.deriveKeySync(keyProv, undefined, undefined, { ...options, key: keyProv, kid }, undefined, isOutboundWarmup)
				const raw = this.resolveRawKeySync(keyProv)
				const keyId = getSafeKeyIdentifier(raw)
				if (isOutboundWarmup) {
					this._setKeyringCached(keyId, res)
					this._setKeyringCached(`kid:${kid}`, res)
				}
				results.push({ kid, res })
			}
			if (isOutboundWarmup) {
				const effectiveActiveKid = options?.activeKid || this.activeKid
				const primary = (effectiveActiveKid && results.find(r => r.kid === effectiveActiveKid)?.res) || results[0]?.res
				if (primary) {
					this._setPrimaryCached(primary, getSafeKeyIdentifier(this.resolveRawKeySync(options?.key)), options)
				}
			}
			return
		}

		const res = this.deriveKeySync(options?.key, undefined, undefined, options, undefined, isOutboundWarmup)
		if (isOutboundWarmup && !options?.key) {
			this._setPrimaryCached(res, getSafeKeyIdentifier(this.resolveRawKeySync(options?.key)), options)
		}
	}

	private resolveRawKeySync(keyProvider?: TCbcKeyProvider | IKeyPair): string | Buffer {
		const target = keyProvider ?? lookupKeyringEntry(this.keys, this.activeKid) ?? this.defaultKey
		if (target === undefined || target === null) throw new Error('[CNodeCryptoEncryptionProvider] No encryption key or keyProvider was supplied.')
		const rawKey = typeof target === 'function' ? target() : target
		if (rawKey instanceof Promise) {
			throw new Error('[CNodeCryptoEncryptionProvider] Async keyProvider functions cannot be used with synchronous methods. Use a string, Buffer, or pre-resolved key.')
		}
		return validateAndNormalizeNodeRawKey(rawKey, 'synchronous Node.js ')
	}

	private async resolveRawKeyAsync(keyProvider?: TCbcKeyProvider | IKeyPair): Promise<string | Buffer> {
		const target = keyProvider ?? lookupKeyringEntry(this.keys, this.activeKid) ?? this.defaultKey
		if (target === undefined || target === null) throw new Error('[CNodeCryptoEncryptionProvider] No encryption key or keyProvider was supplied.')
		const rawKey = typeof target === 'function' ? await target() : target
		return validateAndNormalizeNodeRawKey(rawKey, 'Node.js ')
	}

	private _resolveCachedOrRawBuffer(
		raw: string | Buffer,
		keyProvider: TCbcKeyProvider | IKeyPair | undefined,
		kdfOverride: 'none' | 'pbkdf2' | 'hkdf' | undefined,
		saltOverride: string | Uint8Array | ArrayBuffer | undefined,
		options: IEncryptionContext | undefined,
		iterationsOverride: number | undefined,
		isEncrypt: boolean
	): {
		cached?: INodeKeyCacheEntry
		kdf?: 'none' | 'pbkdf2' | 'hkdf'
		iterations?: number
		hash?: string
		infoKey?: string
		currentKeyId: string
		compoundKey: string
		isDecryptSalt: boolean
		isEncryptSalt: boolean
	} {
		const currentKeyId = getSafeKeyIdentifier(raw)

		if (Buffer.isBuffer(raw)) {
			if (raw.length === 32) {
				if (!isEncrypt) {
					const decryptCacheKey = `raw:${currentKeyId}`
					const cached = getLruCacheEntry(this._decryptKeyCache, decryptCacheKey)
					if (cached) return { cached, currentKeyId, compoundKey: '', isDecryptSalt: false, isEncryptSalt: false }
					const res: INodeKeyCacheEntry = { key: Buffer.from(raw), kdf: 'raw' }
					this._setDecryptKeyCached(decryptCacheKey, res)
					return { cached: res, currentKeyId, compoundKey: '', isDecryptSalt: false, isEncryptSalt: false }
				}
				const cached = getLruCacheEntry(this._keyringCache, currentKeyId)
				if (cached && cached.kdf === 'raw') return { cached, currentKeyId, compoundKey: '', isDecryptSalt: false, isEncryptSalt: false }
				const res: INodeKeyCacheEntry = { key: Buffer.from(raw), kdf: 'raw' }
				this._setKeyringCached(currentKeyId, res)
				if (!keyProvider || keyProvider === this.defaultKey) {
					this._cachedKey = res.key
					this._cachedKdf = 'raw'
					this._cachedKeyId = currentKeyId
				}
				return { cached: res, currentKeyId, compoundKey: '', isDecryptSalt: false, isEncryptSalt: false }
			}
			throw new Error(
				`[CNodeCryptoEncryptionProvider] AES-GCM-256 requires a 32-byte key. Received a Buffer of ${raw.length} bytes. Provide exactly 32 bytes or a string passphrase.`
			)
		}

		const kdf = (kdfOverride || options?.kdf || this._defaultKdf || 'pbkdf2').toLowerCase() as 'none' | 'pbkdf2' | 'hkdf'
		this._assertKdfAllowed(kdf, isEncrypt, options)

		const hash = (options?.kdfHash || this._kdfOptions?.hash || 'SHA-256').toLowerCase().replace('-', '')
		const info = options?.info || this._kdfOptions?.info
		const infoKey = info ? (typeof info === 'string' ? info : CKeyManager.toBase64(info)) : ''

		// Inbound decryption path: strictly isolated from outbound encryption caches
		if (!isEncrypt) {
			if (kdf === 'none') {
				console.warn('[CNodeCryptoEncryptionProvider] WARNING: Decrypting a legacy envelope with no KDF (raw SHA-256 key derivation). This is cryptographically weak. Migrate to pbkdf2 or hkdf.')
				const cachedNone = getLruCacheEntry(this._decryptKeyCache, `none:${currentKeyId}`)
				if (cachedNone) {
					return { cached: cachedNone, currentKeyId, compoundKey: '', isDecryptSalt: false, isEncryptSalt: false }
				}
				return { kdf, hash, currentKeyId, compoundKey: '', isDecryptSalt: false, isEncryptSalt: false }
			}

			assertValidKdfSalt(kdf, saltOverride, '[CNodeCryptoEncryptionProvider]')
			const saltBytes = CKeyManager.resolveSalt(saltOverride)
			const saltKey = Buffer.from(saltBytes.buffer, saltBytes.byteOffset, saltBytes.byteLength).toString('base64')

			const iterations = kdf === 'pbkdf2'
				? resolveAndValidatePbkdf2Iterations({
					iterationsOverride,
					optionsIterations: options?.kdfIterations,
					defaultIterations: this._kdfOptions?.iterations,
					optionsMaxAllowed: options?.maxAllowedIterations,
					providerMaxAllowed: this._maxAllowedIterations,
					context: '[CNodeCryptoEncryptionProvider]'
				})
				: undefined

			const compoundKey = kdf === 'pbkdf2'
				? `${currentKeyId}:pbkdf2:${iterations}:${hash}:${saltKey}`
				: `${currentKeyId}:hkdf:${hash}:${infoKey}:${saltKey}`

			const cached = getLruCacheEntry(this._decryptSaltCache, compoundKey)
			if (cached) {
				return { cached, currentKeyId, compoundKey, isDecryptSalt: true, isEncryptSalt: false }
			}
			return { kdf, iterations, hash, infoKey, currentKeyId, compoundKey, isDecryptSalt: true, isEncryptSalt: false }
		}

		// Outbound encryption path: strictly isolated from inbound decryption caches
		const iterations = kdf === 'pbkdf2'
			? resolveAndValidatePbkdf2Iterations({
				iterationsOverride,
				optionsIterations: options?.kdfIterations,
				defaultIterations: this._kdfOptions?.iterations,
				optionsMaxAllowed: options?.maxAllowedIterations,
				providerMaxAllowed: this._maxAllowedIterations,
				context: '[CNodeCryptoEncryptionProvider]'
			})
			: undefined

		const explicitSalt = saltOverride || options?.kdfSalt
		if (explicitSalt) {
			const saltBytes = CKeyManager.resolveSalt(explicitSalt)
			const saltKey = Buffer.from(saltBytes.buffer, saltBytes.byteOffset, saltBytes.byteLength).toString('base64')
			const compoundKey = kdf === 'pbkdf2'
				? `${currentKeyId}:pbkdf2:${iterations}:${hash}:${saltKey}`
				: `${currentKeyId}:hkdf:${hash}:${infoKey}:${saltKey}`
			const cached = getLruCacheEntry(this._encryptSaltCache, compoundKey)
			if (cached) {
				return { cached, currentKeyId, compoundKey, isDecryptSalt: false, isEncryptSalt: true }
			}
			return { kdf, iterations, hash, infoKey, currentKeyId, compoundKey, isDecryptSalt: false, isEncryptSalt: true }
		}

		const matchesKdf = this._cachedKdf !== undefined && kdf === this._cachedKdf.toLowerCase()
		const matchesIter = kdf !== 'pbkdf2' || (this._cachedIter !== undefined && iterations === this._cachedIter)
		const matchesHash = this._cachedHash !== undefined && hash === this._cachedHash.toLowerCase().replace('-', '')
		const matchesInfo = kdf !== 'hkdf' || (this._cachedInfoKey || '') === infoKey

		if (this._cachedKey && matchesKdf && matchesIter && matchesHash && matchesInfo && this._cachedKeyId === currentKeyId) {
			return {
				cached: { key: this._cachedKey, salt: this._cachedSalt, kdf: this._cachedKdf, iter: this._cachedIter, hash: this._cachedHash, infoKey: this._cachedInfoKey },
				currentKeyId,
				compoundKey: '',
				isDecryptSalt: false,
				isEncryptSalt: false
			}
		}

		const cached = getLruCacheEntry(this._keyringCache, currentKeyId)
		if (
			cached &&
			cached.kdf?.toLowerCase() === kdf &&
			(kdf !== 'pbkdf2' || cached.iter === iterations) &&
			(!cached.hash || cached.hash === hash) &&
			(kdf !== 'hkdf' || (cached.infoKey || '') === infoKey)
		) {
			return { cached, currentKeyId, compoundKey: '', isDecryptSalt: false, isEncryptSalt: false }
		}

		return { kdf, iterations, hash, infoKey, currentKeyId, compoundKey: '', isDecryptSalt: false, isEncryptSalt: false }
	}

	private _recordOutboundDerivedKey(
		res: INodeKeyCacheEntry,
		currentKeyId: string,
		keyProvider: TCbcKeyProvider | IKeyPair | undefined,
		saltOverride: string | Uint8Array | ArrayBuffer | undefined,
		options?: IEncryptionContext
	): INodeKeyCacheEntry {
		if (!saltOverride && !options?.kdfSalt) {
			this._setKeyringCached(currentKeyId, res)
			if (!keyProvider || keyProvider === this.defaultKey) {
				this._setPrimaryCached(res, currentKeyId, options)
			}
		}
		return res
	}

	private deriveKeySync(
		keyProvider?: TCbcKeyProvider | IKeyPair,
		kdfOverride?: 'none' | 'pbkdf2' | 'hkdf',
		saltOverride?: string | Uint8Array | ArrayBuffer,
		options?: IEncryptionContext,
		iterationsOverride?: number,
		isEncrypt: boolean = false
	): INodeKeyCacheEntry {
		const raw = this.resolveRawKeySync(keyProvider)
		const prep = this._resolveCachedOrRawBuffer(raw, keyProvider, kdfOverride, saltOverride, options, iterationsOverride, isEncrypt)
		if (prep.cached) return prep.cached

		const passphrase = raw as string
		const kdf = prep.kdf!
		const hash = prep.hash!
		let res: INodeKeyCacheEntry

		if (kdf === 'pbkdf2') {
			const saltSource = isEncrypt ? (saltOverride || options?.kdfSalt || this._kdfOptions?.salt) : saltOverride
			const saltBytes = CKeyManager.resolveSalt(saltSource)
			const saltBuf = Buffer.from(saltBytes.buffer, saltBytes.byteOffset, saltBytes.byteLength)
			const iterations = prep.iterations!
			if (prep.isDecryptSalt) claimSaltDerivationSlotSync(options, prep.compoundKey)
			const key = crypto.pbkdf2Sync(passphrase, saltBuf, iterations, 32, hash)
			res = { key, salt: saltBuf.toString('base64'), kdf: 'PBKDF2', iter: iterations, hash }
			if (isEncrypt) {
				res = this._recordOutboundDerivedKey(res, prep.currentKeyId, keyProvider, saltOverride, options)
			}
		} else if (kdf === 'hkdf') {
			console.warn('[CNodeCryptoEncryptionProvider] ADVISORY: HKDF is designed for high-entropy input key material (IKM), not low-entropy human passphrases. Use "pbkdf2" for password-derived encryption.')
			const saltSource = isEncrypt ? (saltOverride || options?.kdfSalt || this._kdfOptions?.salt) : saltOverride
			const saltBytes = CKeyManager.resolveSalt(saltSource)
			const saltBuf = Buffer.from(saltBytes.buffer, saltBytes.byteOffset, saltBytes.byteLength)
			const info = resolveInfoBuffer(options?.info || this._kdfOptions?.info)
			const key = Buffer.from(crypto.hkdfSync(hash, passphrase, saltBuf, info, 32))
			res = { key, salt: saltBuf.toString('base64'), kdf: 'HKDF', hash, infoKey: prep.infoKey }
			if (isEncrypt) {
				res = this._recordOutboundDerivedKey(res, prep.currentKeyId, keyProvider, saltOverride, options)
			}
		} else {
			const key = crypto.createHash('sha256').update(passphrase, 'utf8').digest()
			res = { key, kdf: 'none' }
			this._setDecryptKeyCached(`none:${prep.currentKeyId}`, res)
		}

		if (prep.isDecryptSalt && prep.compoundKey) {
			this._setDecryptSaltCached(prep.compoundKey, res)
		} else if (prep.isEncryptSalt && prep.compoundKey) {
			this._setEncryptSaltCached(prep.compoundKey, res)
		}
		return res
	}

	private async deriveKeyAsync(
		keyProvider?: TCbcKeyProvider | IKeyPair,
		kdfOverride?: 'none' | 'pbkdf2' | 'hkdf',
		saltOverride?: string | Uint8Array | ArrayBuffer,
		options?: IEncryptionContext,
		iterationsOverride?: number,
		isEncrypt: boolean = false
	): Promise<INodeKeyCacheEntry> {
		const raw = await this.resolveRawKeyAsync(keyProvider)
		const prep = this._resolveCachedOrRawBuffer(raw, keyProvider, kdfOverride, saltOverride, options, iterationsOverride, isEncrypt)
		if (prep.cached) return prep.cached

		if (prep.isDecryptSalt && prep.compoundKey) {
			const inFlight = this._inFlightSaltDerivations.get(prep.compoundKey)
			if (inFlight) return await inFlight
		}

		const passphrase = raw as string
		const kdf = prep.kdf!
		const hash = prep.hash!

		const executeDerivation = async (): Promise<INodeKeyCacheEntry> => {
			if (kdf === 'pbkdf2') {
				const saltSource = isEncrypt ? (saltOverride || options?.kdfSalt || this._kdfOptions?.salt) : saltOverride
				const saltBytes = CKeyManager.resolveSalt(saltSource)
				const saltBuf = Buffer.from(saltBytes.buffer, saltBytes.byteOffset, saltBytes.byteLength)
				const iterations = prep.iterations!
				const key = await new Promise<Buffer>((resolve, reject) => {
					crypto.pbkdf2(passphrase, saltBuf, iterations, 32, hash, (err, derived) => (err ? reject(err) : resolve(derived)))
				})
				const res: INodeKeyCacheEntry = { key, salt: saltBuf.toString('base64'), kdf: 'PBKDF2', iter: iterations, hash }
				return isEncrypt ? this._recordOutboundDerivedKey(res, prep.currentKeyId, keyProvider, saltOverride, options) : res
			}

			if (kdf === 'hkdf') {
				console.warn('[CNodeCryptoEncryptionProvider] ADVISORY: HKDF is designed for high-entropy input key material (IKM), not low-entropy human passphrases. Use "pbkdf2" for password-derived encryption.')
				const saltSource = isEncrypt ? (saltOverride || options?.kdfSalt || this._kdfOptions?.salt) : saltOverride
				const saltBytes = CKeyManager.resolveSalt(saltSource)
				const saltBuf = Buffer.from(saltBytes.buffer, saltBytes.byteOffset, saltBytes.byteLength)
				const info = resolveInfoBuffer(options?.info || this._kdfOptions?.info)
				const key = await new Promise<Buffer>((resolve, reject) => {
					crypto.hkdf(hash, passphrase, saltBuf, info, 32, (err, derived) => (err ? reject(err) : resolve(Buffer.from(derived))))
				})
				const res: INodeKeyCacheEntry = { key, salt: saltBuf.toString('base64'), kdf: 'HKDF', hash, infoKey: prep.infoKey }
				return isEncrypt ? this._recordOutboundDerivedKey(res, prep.currentKeyId, keyProvider, saltOverride, options) : res
			}

			const key = crypto.createHash('sha256').update(passphrase, 'utf8').digest()
			const res: INodeKeyCacheEntry = { key, kdf: 'none' }
			this._setDecryptKeyCached(`none:${prep.currentKeyId}`, res)
			return res
		}

		if (prep.isDecryptSalt && prep.compoundKey) {
			const inFlightPromise = runWithSaltDerivationSlot(kdf === 'pbkdf2', options, prep.compoundKey, executeDerivation)
			this._inFlightSaltDerivations.set(prep.compoundKey, inFlightPromise)
			try {
				const res = await inFlightPromise
				this._setDecryptSaltCached(prep.compoundKey, res)
				return res
			} finally {
				this._inFlightSaltDerivations.delete(prep.compoundKey)
			}
		}

		const res = await executeDerivation()
		if (prep.isEncryptSalt && prep.compoundKey) {
			this._setEncryptSaltCached(prep.compoundKey, res)
		}
		return res
	}

	static override isEncrypted(payload: unknown): boolean {
		if (!payload || typeof payload !== 'object') return false
		const env = payload as Record<string, unknown>
		return env.__encrypted === true && typeof env.ciphertext === 'string' && typeof env.iv === 'string'
	}

	override isEncrypted(payload: unknown): boolean {
		return CNodeCryptoEncryptionProvider.isEncrypted(payload)
	}

	protected override _assertSupportedEnvelopeAlgorithm(alg?: string): void {
		if (alg && alg !== 'AES-GCM') {
			throw new Error(`[CNodeCryptoEncryptionProvider] Unsupported or mismatched algorithm: expected 'AES-GCM', got '${alg}'`)
		}
	}

	protected override _validateEnvelopeIv(iv: string): void {
		decodeAndValidateAesGcmIv(iv, 'CNodeCryptoEncryptionProvider')
	}

	private _validateDecryptPreconditions(payload: IEncryptedPayload, options?: IEncryptionContext): void {
		const metaErr = this._validateEnvelopeMetadata(payload, options)
		if (metaErr) throw metaErr
		this._assertSupportedEnvelopeAlgorithm(payload.alg)
		if (!payload.iv) {
			throw new Error('[CNodeCryptoEncryptionProvider] Decryption rejected: missing IV in envelope')
		}
		this._validateEnvelopeIv(payload.iv)
	}

	private _decryptEnvelopeSyncWithAadFallback(
		payload: IEncryptedPayload,
		key: Buffer,
		options?: IEncryptionContext
	): unknown {
		const aad = this._resolveEffectiveAad(options, true)
		const { aadBytes, hasAad, canUseUnboundFallback } = resolveDecryptionAadOrThrow(
			'CNodeCryptoEncryptionProvider',
			payload,
			aad,
			options,
			this.allowUnboundAadFallback
		)
		let decrypted: Buffer
		try {
			decrypted = unsealNodeAesGcmRaw(payload, key, aadBytes, CNodeCryptoEncryptionProvider.createDecipheriv)
		} catch (firstErr: unknown) {
			if (!payload.aad && hasAad && canUseUnboundFallback) {
				try {
					decrypted = unsealNodeAesGcmRaw(payload, key, undefined, CNodeCryptoEncryptionProvider.createDecipheriv)
				} catch {
					throw firstErr
				}
			} else {
				throw firstErr
			}
		}
		return parseDecryptedJsonSafely(decrypted, 'CNodeCryptoEncryptionProvider')
	}

	private _decryptFieldPayloadSyncWithKey(
		fieldPayload: IEncryptedPayload,
		derivedKey: Buffer,
		fieldKey: string,
		boundOptions: IEncryptionContext,
		baseOptions: IEncryptionContext | undefined,
		options?: IEncryptionContext
	): unknown {
		try {
			return this._decryptEnvelopeSyncWithAadFallback(fieldPayload, derivedKey, boundOptions)
		} catch (err: unknown) {
			if (isAuthOrDecryptionError(err)) {
				const fallbackOptsList = buildFieldAadFallbackOptions(
					boundOptions,
					baseOptions,
					fieldKey,
					options,
					this.allowUnboundAadFallback
				)
				for (const fallbackOpts of fallbackOptsList) {
					try {
						return this._decryptEnvelopeSyncWithAadFallback(fieldPayload, derivedKey, fallbackOpts)
					} catch {
						// continue to next fallback
					}
				}
			}
			throw err
		}
	}

	encryptValueSync(data: unknown, options?: IEncryptionContext): IEncryptedPayload {
		const resolvedOptions = this._resolveOutboundKeyringOptions(options)
		const derived = this.deriveKeySync(
			resolvedOptions?.key,
			resolvedOptions?.kdf,
			resolvedOptions?.kdfSalt,
			resolvedOptions,
			undefined,
			true
		)
		try {
			const kid = resolvedOptions?.kid || resolvedOptions?.keyId || this.activeKid || this._configuredKid
			const plaintextBytes = serializePlaintextToBytes(data)
			const aadBytes = aadToBytes(this._resolveEffectiveAad(resolvedOptions, false))
			const aadScheme = resolveAadScheme(resolvedOptions, aadBytes)
			return sealNodeAesGcmEnvelope(plaintextBytes, derived, aadBytes, kid, CNodeCryptoEncryptionProvider.randomBytes, aadScheme)
		} finally {
			if (!this.isKeyRetained(derived.key)) derived.key.fill(0)
		}
	}

	decryptValueSync(payload: IEncryptedPayload, options?: IEncryptionContext): unknown {
		options = attachSaltDerivationBudget(options, this.maxSaltDerivations)
		try {
			this._validateDecryptPreconditions(payload, options)
			const kdfFromEnvelope = payload.kdf ? (payload.kdf.toLowerCase() as 'pbkdf2' | 'hkdf' | 'none') : 'none'
			const saltBytes = payload.salt ? CKeyManager.fromBase64(payload.salt) : undefined
			const envelopeKey = this._resolveDecryptionKeyForEnvelope(payload, options)
			const { key } = this.deriveKeySync(
				envelopeKey !== undefined ? envelopeKey : options?.key,
				kdfFromEnvelope,
				saltBytes,
				options,
				payload.iter
			)
			try {
				return this._decryptEnvelopeSyncWithAadFallback(payload, key, options)
			} finally {
				if (!this.isKeyRetained(key)) key.fill(0)
			}
		} catch (err: unknown) {
			throw normalizeDecryptError(err, 'CNodeCryptoEncryptionProvider')
		}
	}

	encryptSync<T extends Record<string, unknown>, K extends string = string>(
		data: T,
		options: IEncryptionContext & { fields: readonly K[] }
	): TEncryptedRecord<T, K, IEncryptedPayload & { iv: string }>
	encryptSync<T extends Record<string, unknown>, K extends string = string>(
		data: T[],
		options: IEncryptionContext & { fields: readonly K[] }
	): TEncryptedRecord<T, K, IEncryptedPayload & { iv: string }>[]
	encryptSync<T extends Record<string, unknown>>(
		data: T,
		options: IEncryptionContext & { valueEncryption: true }
	): { [P in keyof T]: IEncryptedPayload & { iv: string } }
	encryptSync<T extends Record<string, unknown>>(
		data: T[],
		options: IEncryptionContext & { valueEncryption: true }
	): { [P in keyof T]: IEncryptedPayload & { iv: string } }[]
	encryptSync(data: unknown, options?: IEncryptionContext): IEncryptedPayload & { iv: string }
	encryptSync(data: unknown, options?: IEncryptionContext): unknown {
		if (data === undefined || data === null) return data
		if (this.isEncrypted(data)) return data

		options = this._resolveOutboundKeyringOptions(options)

		if (options?.valueEncryption === false && (!options.fields || options.fields.length === 0)) {
			return this.encryptValueSync(data, options)
		}

		if (Array.isArray(data)) {
			if (data.length === 0) return data
			if (options?.fields && options.fields.length > 0) {
				if (!hasArrayUnencryptedField(data, options.fields, v => this.isEncrypted(v))) {
					return data
				}
				this.warmupKeySync(options)
				const itemOptions = { ...options, _warmed: true }
				return data.map(item => this.encryptSync(item, itemOptions))
			}
			if (options?.valueEncryption === true) {
				this.warmupKeySync(options)
				const itemOptions = { ...options, _warmed: true }
				return data.map(item => this.encryptSync(item, itemOptions))
			}
			return this.encryptValueSync(data, options)
		}

		const keysToEncrypt = resolveRecordKeysToEncrypt(data, options, v => this.isEncrypted(v))
		if (keysToEncrypt !== null) {
			if (keysToEncrypt.length === 0) {
				return options?.valueEncryption === true && (!options.fields || options.fields.length === 0)
					? { ...(data as Record<string, unknown>) }
					: data
			}
			if (!(options as (IEncryptionContext & { _warmed?: boolean }) | undefined)?._warmed) this.warmupKeySync(options)
			const result: Record<string, unknown> = { ...(data as Record<string, unknown>) }
			for (const field of keysToEncrypt) {
				safeSetProperty(result, field, this.encryptValueSync(result[field], this._bindFieldAad(data, field, options)))
			}
			return result
		}

		return this.encryptValueSync(data, options)
	}

	private _decryptRowSync(
		item: unknown,
		options: IEncryptionContext | undefined,
		rowIndex: number | undefined,
		keyCache: Map<string, Buffer>
	): unknown {
		if (item === undefined || item === null) return item
		if (this.isEncrypted(item)) {
			const envItem = item as IEncryptedPayload
			const envelopeKey = this._resolveDecryptionKeyForEnvelope(envItem, options)
			const envelopeOptions = envelopeKey !== options?.key ? { ...options, key: envelopeKey } : options
			try {
				return this.decryptValueSync(envItem, envelopeOptions)
			} catch (err: unknown) {
				return this._handleDecryptError(err instanceof Error ? err : new Error(String(err)), envItem, '', envItem, rowIndex, envelopeOptions)
			}
		}

		if (typeof item === 'object' && !(item instanceof Uint8Array) && !(item instanceof ArrayBuffer) && !Buffer.isBuffer(item)) {
			const record = item as Record<string, unknown>
			const prepared = prepareRecordForDecrypt(record, options, v => this.isEncrypted(v), 'CNodeCryptoEncryptionProvider')
			if (prepared.emptyStrictError) {
				return this._handleDecryptError(prepared.emptyStrictError, record, '', record, rowIndex, options)
			}

			const { keysToDecrypt, strictViolationKeys } = prepared
			if (keysToDecrypt.length === 0 && strictViolationKeys.length === 0) {
				return record
			}

			const result = clonePreservingProto(record)
			for (const key of strictViolationKeys) {
				const err = new Error(`[CNodeCryptoEncryptionProvider] Strict decryption violation: field '${key}' contains unencrypted plaintext.`)
				safeSetProperty(result, key, this._handleDecryptError(err, result, key, record[key], rowIndex, options))
			}

			for (const key of keysToDecrypt) {
				const fieldPayload = result[key] as IEncryptedPayload
				const envelopeKey = this._resolveDecryptionKeyForEnvelope(fieldPayload, options)
				const baseOptions = envelopeKey !== options?.key ? { ...options, key: envelopeKey } : options
				const boundOptions = this._bindFieldAad(record, key, baseOptions)

				try {
					this._validateDecryptPreconditions(fieldPayload, boundOptions)
					const effectiveKey = envelopeKey !== undefined ? envelopeKey : options?.key
					const keyId = getSafeKeyIdentifier(effectiveKey ?? this.defaultKey)
					const memoKey = `${keyId}:${fieldPayload.salt || '__no_salt__'}:${fieldPayload.kid || ''}:${fieldPayload.kdf || ''}:${fieldPayload.iter || ''}`
					let derivedKey = keyCache.get(memoKey)
					if (!derivedKey) {
						const kdfFromEnvelope = fieldPayload.kdf ? (fieldPayload.kdf.toLowerCase() as 'pbkdf2' | 'hkdf' | 'none') : 'none'
						derivedKey = this.deriveKeySync(
							effectiveKey,
							kdfFromEnvelope,
							fieldPayload.salt ? CKeyManager.fromBase64(fieldPayload.salt) : undefined,
							boundOptions,
							fieldPayload.iter
						).key
						keyCache.set(memoKey, derivedKey)
					}
					const decryptedVal = this._decryptFieldPayloadSyncWithKey(fieldPayload, derivedKey, key, boundOptions, baseOptions, options)
					safeSetProperty(result, key, decryptedVal)
				} catch (err: unknown) {
					safeSetProperty(result, key, this._handleDecryptError(normalizeDecryptError(err, 'CNodeCryptoEncryptionProvider'), result, key, fieldPayload, rowIndex, boundOptions))
				}
			}
			return result
		}

		if (options?.strict) {
			const err = new Error('[CNodeCryptoEncryptionProvider] Strict decryption violation: unencrypted primitive or non-envelope payload cannot be accepted under strict mode.')
			return this._handleDecryptError(err, item, '', item, rowIndex, options)
		}
		return item
	}

	decryptSync<T extends Record<string, unknown>>(
		payload: T,
		options: IEncryptionContext & { fields: readonly string[] }
	): TDecryptedRecord<T>
	decryptSync<T extends Record<string, unknown>>(
		payload: T[],
		options: IEncryptionContext & { fields: readonly string[] }
	): TDecryptedRecord<T>[]
	decryptSync<T extends Record<string, unknown>>(payload: T, options?: IEncryptionContext): TDecryptedRecord<T>
	decryptSync<T extends Record<string, unknown>>(payload: T[], options?: IEncryptionContext): TDecryptedRecord<T>[]
	decryptSync<T = TDefaultDecryptedValue>(payload: unknown, options?: IEncryptionContext): T
	decryptSync(payload: unknown, options?: IEncryptionContext): unknown {
		if (payload === undefined || payload === null) return payload
		options = attachSaltDerivationBudget(options, this.maxSaltDerivations)
		const keyCache = new Map<string, Buffer>()
		try {
			if (Array.isArray(payload)) {
				return payload.map((item, index) => this._decryptRowSync(item, options, index, keyCache))
			}
			return this._decryptRowSync(payload, options, undefined, keyCache)
		} finally {
			for (const k of keyCache.values()) {
				if (!this.isKeyRetained(k)) k.fill(0)
			}
			keyCache.clear()
		}
	}

	encryptFieldsSync<T extends Record<string, unknown>, K extends string = string>(
		data: T,
		fields: readonly K[]
	): TEncryptedRecord<T, K, IEncryptedPayload & { iv: string }>
	encryptFieldsSync<T extends Record<string, unknown>, K extends string = string>(
		data: T[],
		fields: readonly K[]
	): TEncryptedRecord<T, K, IEncryptedPayload & { iv: string }>[]
	encryptFieldsSync(data: unknown, fields: string[]): unknown
	encryptFieldsSync(data: unknown, fields: string[]): unknown { return this.encryptSync(data, { fields }) }

	decryptFieldsSync<T extends Record<string, unknown>>(
		data: T,
		fields: readonly string[],
		options?: IEncryptionContext
	): TDecryptedRecord<T>
	decryptFieldsSync<T extends Record<string, unknown>>(
		data: T[],
		fields: readonly string[],
		options?: IEncryptionContext
	): TDecryptedRecord<T>[]
	decryptFieldsSync(data: unknown, fields: string[], options?: IEncryptionContext): unknown
	decryptFieldsSync(data: unknown, fields: string[], options?: IEncryptionContext): unknown { return this.decryptSync(data, { ...options, fields }) }

	async encryptFields<T extends Record<string, unknown>, K extends string = string>(
		data: T,
		fields: readonly K[]
	): Promise<TEncryptedRecord<T, K, IEncryptedPayload & { iv: string }>>
	async encryptFields<T extends Record<string, unknown>, K extends string = string>(
		data: T[],
		fields: readonly K[]
	): Promise<TEncryptedRecord<T, K, IEncryptedPayload & { iv: string }>[]>
	async encryptFields(data: unknown, fields: string[]): Promise<unknown>
	async encryptFields(data: unknown, fields: string[]): Promise<unknown> { return this.encrypt(data, { fields }) }

	async decryptFields<T extends Record<string, unknown>>(
		data: T,
		fields: readonly string[],
		options?: IEncryptionContext
	): Promise<TDecryptedRecord<T>>
	async decryptFields<T extends Record<string, unknown>>(
		data: T[],
		fields: readonly string[],
		options?: IEncryptionContext
	): Promise<TDecryptedRecord<T>[]>
	async decryptFields(data: unknown, fields: string[], options?: IEncryptionContext): Promise<unknown>
	async decryptFields(data: unknown, fields: string[], options?: IEncryptionContext): Promise<unknown> { return this.decrypt(data, { ...options, fields }) }

	protected override async _resolveEncryptKeyMaterial(options?: IEncryptionContext): Promise<ICachedNodeKeyEntry> {
		return this.deriveKeyAsync(options?.key, options?.kdf, options?.kdfSalt, options, undefined, true)
	}

	protected override _releaseEncryptKeyMaterial(derived: ICachedNodeKeyEntry): void {
		if (derived?.key && !this.isKeyRetained(derived.key)) derived.key.fill(0)
	}

	protected override async _sealPayload(
		plaintextBytes: Uint8Array,
		derived: ICachedNodeKeyEntry,
		aadBytes: Uint8Array | undefined,
		options?: IEncryptionContext
	): Promise<IEncryptedPayload> {
		const kid = options?.kid || options?.keyId || this.activeKid || this._configuredKid
		const aadScheme = resolveAadScheme(options, aadBytes)
		return sealNodeAesGcmEnvelope(plaintextBytes, derived, aadBytes, kid, CNodeCryptoEncryptionProvider.randomBytes, aadScheme)
	}

	protected override _beginDecryptBatchSession(): INodeDecryptBatchSession {
		const keyCache = new Map<string, Promise<Buffer>>()
		const tempBuffers = new Set<Buffer>()
		return {
			keyCache,
			tempBuffers,
			dispose: () => {
				for (const buf of tempBuffers) {
					if (!this.isKeyRetained(buf)) buf.fill(0)
				}
				tempBuffers.clear()
				keyCache.clear()
			}
		}
	}

	protected override async _resolveDecryptKeyMaterial(
		payload: IEncryptedPayload,
		options?: IEncryptionContext,
		session?: IDecryptBatchSession
	): Promise<Buffer> {
		const kdfFromEnvelope = payload.kdf ? (payload.kdf.toLowerCase() as 'pbkdf2' | 'hkdf' | 'none') : 'none'
		const saltBytes = payload.salt ? CKeyManager.fromBase64(payload.salt) : undefined
		const envelopeKey = this._resolveDecryptionKeyForEnvelope(payload, options)
		const effectiveKey = envelopeKey !== undefined ? envelopeKey : options?.key
		const nodeSession = session as INodeDecryptBatchSession | undefined

		const derive = async (): Promise<Buffer> => {
			const res = await this.deriveKeyAsync(effectiveKey, kdfFromEnvelope, saltBytes, options, payload.iter)
			if (nodeSession?.tempBuffers && !this.isKeyRetained(res.key)) {
				nodeSession.tempBuffers.add(res.key)
			}
			return res.key
		}

		if (nodeSession?.keyCache) {
			const keyId = getSafeKeyIdentifier(effectiveKey ?? this.defaultKey)
			const memoKey = `${keyId}:${payload.salt || '__no_salt__'}:${payload.kid || ''}:${payload.kdf || ''}:${payload.iter || ''}:${options?.kdfHash || ''}`
			let cached = nodeSession.keyCache.get(memoKey)
			if (!cached) {
				cached = derive().catch(err => {
					nodeSession.keyCache.delete(memoKey)
					throw err
				})
				nodeSession.keyCache.set(memoKey, cached)
			}
			return await cached
		}

		return await derive()
	}

	protected override _releaseDecryptKeyMaterial(key: Buffer, session?: IDecryptBatchSession): void {
		if (!session && key && !this.isKeyRetained(key)) {
			key.fill(0)
		}
	}

	protected override async _unsealPayload(
		payload: IEncryptedPayload,
		key: Buffer,
		aadBytes: Uint8Array | undefined
	): Promise<Buffer> {
		return unsealNodeAesGcmRaw(payload, key, aadBytes, CNodeCryptoEncryptionProvider.createDecipheriv)
	}
}
