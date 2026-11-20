import type * as NodeCrypto from 'node:crypto'
import type {
	IBaseEncryptionProviderOptions,
	IEncryptedPayload,
	IEncryptionContext,
	TKeyProvider,
	IKeyPair,
	IKDFOptions,
	TKdfStrategy
} from './types'
import { AEncryptionProvider, type IDecryptBatchSession } from './AEncryptionProvider'
import { CKeyManager } from './CKeyManager'
import {
	safeSetProperty,
	getSafeKeyIdentifier,
	getLruCacheEntry,
	setLruCacheEntry,
	DEFAULT_KEY_CACHE_MAX_SIZE,
	isAuthOrDecryptionError,
	DEFAULT_PBKDF2_ITERATIONS,
	DEFAULT_MAX_ALLOWED_ITERATIONS,
	attachSaltDerivationBudget,
	acquireSaltDerivationSlot,
	claimSaltDerivationSlotSync
} from './cryptoUtils'
import {
	aadToBytes,
	buildFieldAadFallbackOptions,
	clonePreservingProto,
	hasArrayUnencryptedField,
	normalizeDecryptError,
	parseDecryptedJsonSafely,
	prepareRecordForDecrypt,
	resolveDecryptionAadOrThrow,
	resolveRecordKeysToEncrypt,
	serializePlaintextToBytes
} from './encryptionHelpers'
import {
	assertNodeKdfAllowed,
	getNodeCrypto,
	insertWithSaltLruEviction,
	resolveInfoBuffer,
	sealNodeAesGcmEnvelope,
	unsealNodeAesGcmRaw,
	validateAndNormalizeNodeRawKey,
	type ICachedNodeKeyEntry
} from './nodeCryptoHelpers'

interface INodeDecryptBatchSession extends IDecryptBatchSession {
	keyCache: Map<string, Promise<Buffer>>
	tempBuffers: Set<Buffer>
}

const crypto = new Proxy({} as typeof NodeCrypto, {
	get: (_target, prop) => (getNodeCrypto() as any)[prop]
})

export interface ICNodeCryptoOptions extends IBaseEncryptionProviderOptions {}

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
	static randomBytes(length: number): Buffer {
		return crypto.randomBytes(length)
	}

	static createDecipheriv(algorithm: string, key: NodeCrypto.CipherKey, iv: NodeCrypto.BinaryLike | null, options?: NodeCrypto.CipherCCMOptions): NodeCrypto.DecipherGCM {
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
	private _keyringCache: Map<string, ICachedNodeKeyEntry> = new Map()
	private _decryptSaltCache: Map<string, ICachedNodeKeyEntry> = new Map()
	private _inFlightSaltDerivations: Map<string, Promise<ICachedNodeKeyEntry>> = new Map()

	constructor(key?: TKeyProvider | IKeyPair, options?: ICNodeCryptoOptions) {
		super(key, options)
		if (options) {
			if (options.allowInsecureKdf !== undefined) this._allowInsecureKdf = options.allowInsecureKdf
			if (options.maxAllowedIterations !== undefined) this._maxAllowedIterations = options.maxAllowedIterations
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

	private _wipeCachedBuffers(): void {
		if (this._cachedKey) {
			this._cachedKey.fill(0)
			this._cachedKey = undefined
		}
		for (const entry of this._keyringCache.values()) {
			entry.key.fill(0)
		}
		this._keyringCache.clear()
		for (const entry of this._decryptSaltCache.values()) {
			entry.key.fill(0)
		}
		this._decryptSaltCache.clear()
		this._inFlightSaltDerivations.clear()
		this._cachedSalt = undefined
		this._cachedKdf = undefined
		this._cachedIter = undefined
		this._cachedHash = undefined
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
		for (const entry of this._decryptSaltCache.values()) {
			if (entry.key !== this._cachedKey) entry.key.fill(0)
		}
		this._decryptSaltCache.clear()
		this._inFlightSaltDerivations.clear()
		this._keyringCache.clear()
	}

	private _setPrimaryCached(res: ICachedNodeKeyEntry, keyId: string, options?: IEncryptionContext): void {
		this._cachedKey = res.key
		this._cachedSalt = res.salt
		this._cachedKdf = res.kdf
		this._cachedIter = res.iter
		this._cachedHash = options?.kdfHash || this._kdfOptions?.hash || 'SHA-256'
		this._cachedKeyId = keyId
	}

	private _setKeyringCached(key: string, entry: ICachedNodeKeyEntry): void {
		setLruCacheEntry(this._keyringCache, key, entry, DEFAULT_KEY_CACHE_MAX_SIZE, (_evictedKey, evictedEntry) => {
			if (!this.isKeyRetained(evictedEntry.key)) {
				evictedEntry.key.fill(0)
			}
		})
	}

	override async warmupKey(options?: IEncryptionContext): Promise<void> {
		const effectiveKeys = options?.keys || this.keys
		if (effectiveKeys && Object.keys(effectiveKeys).length > 0) {
			const results = await Promise.all(
				Object.entries(effectiveKeys).map(async ([kid, keyProv]) => {
					const res = await this.deriveKeyAsync(keyProv, undefined, undefined, { ...options, key: keyProv, kid })
					const raw = await this.resolveRawKeyAsync(keyProv)
					const keyId = getSafeKeyIdentifier(raw)
					this._setKeyringCached(keyId, res)
					this._setKeyringCached(`kid:${kid}`, res)
					return { kid, res }
				})
			)
			const effectiveActiveKid = options?.activeKid || this.activeKid
			const primary = (effectiveActiveKid && results.find(r => r.kid === effectiveActiveKid)?.res) || results[0]?.res
			if (primary) {
				this._setPrimaryCached(primary, getSafeKeyIdentifier(await this.resolveRawKeyAsync(options?.key)), options)
			}
			return
		}

		const res = await this.deriveKeyAsync(options?.key, undefined, undefined, options)
		if (!options?.key) {
			this._setPrimaryCached(res, getSafeKeyIdentifier(await this.resolveRawKeyAsync(options?.key)), options)
		}
	}

	warmupKeySync(options?: IEncryptionContext): void {
		const effectiveKeys = options?.keys || this.keys
		if (effectiveKeys && Object.keys(effectiveKeys).length > 0) {
			const results: { kid: string; res: ICachedNodeKeyEntry }[] = []
			for (const [kid, keyProv] of Object.entries(effectiveKeys)) {
				const res = this.deriveKeySync(keyProv, undefined, undefined, { ...options, key: keyProv, kid })
				const raw = this.resolveRawKeySync(keyProv)
				const keyId = getSafeKeyIdentifier(raw)
				this._setKeyringCached(keyId, res)
				this._setKeyringCached(`kid:${kid}`, res)
				results.push({ kid, res })
			}
			const effectiveActiveKid = options?.activeKid || this.activeKid
			const primary = (effectiveActiveKid && results.find(r => r.kid === effectiveActiveKid)?.res) || results[0]?.res
			if (primary) {
				this._setPrimaryCached(primary, getSafeKeyIdentifier(this.resolveRawKeySync(options?.key)), options)
			}
			return
		}

		const res = this.deriveKeySync(options?.key, undefined, undefined, options)
		if (!options?.key) {
			this._setPrimaryCached(res, getSafeKeyIdentifier(this.resolveRawKeySync(options?.key)), options)
		}
	}

	private resolveRawKeySync(keyProvider?: TKeyProvider | IKeyPair | any): string | Buffer {
		const target = keyProvider || (this.activeKid && this.keys ? this.keys[this.activeKid] : undefined) || this.defaultKey
		if (!target) throw new Error('[CNodeCryptoEncryptionProvider] No encryption key or keyProvider was supplied.')
		const rawKey = typeof target === 'function' ? (target as any)() : target
		if (rawKey instanceof Promise) {
			throw new Error('[CNodeCryptoEncryptionProvider] Async keyProvider functions cannot be used with synchronous methods. Use a string, Buffer, or pre-resolved key.')
		}
		return validateAndNormalizeNodeRawKey(rawKey, 'synchronous Node.js ')
	}

	private async resolveRawKeyAsync(keyProvider?: TKeyProvider | IKeyPair | any): Promise<string | Buffer> {
		const target = keyProvider || (this.activeKid && this.keys ? this.keys[this.activeKid] : undefined) || this.defaultKey
		if (!target) throw new Error('[CNodeCryptoEncryptionProvider] No encryption key or keyProvider was supplied.')
		const rawKey = typeof target === 'function' ? await target() : target
		return validateAndNormalizeNodeRawKey(rawKey, 'Node.js ')
	}

	private _resolveCachedOrRawBuffer(
		raw: string | Buffer,
		keyProvider: any,
		kdfOverride: 'none' | 'pbkdf2' | 'hkdf' | undefined,
		saltOverride: string | Uint8Array | ArrayBuffer | undefined,
		options: IEncryptionContext | undefined,
		iterationsOverride: number | undefined,
		isEncrypt: boolean
	): { cached?: ICachedNodeKeyEntry; kdf?: 'none' | 'pbkdf2' | 'hkdf'; currentKeyId: string; compoundKey: string } {
		const currentKeyId = getSafeKeyIdentifier(raw)
		if (Buffer.isBuffer(raw)) {
			if (raw.length === 32) {
				const cached = getLruCacheEntry(this._keyringCache, currentKeyId)
				if (cached) return { cached, currentKeyId, compoundKey: '' }
				const res: ICachedNodeKeyEntry = { key: Buffer.from(raw), kdf: 'raw' }
				this._setKeyringCached(currentKeyId, res)
				if (!keyProvider || keyProvider === this.defaultKey) {
					this._cachedKey = res.key
					this._cachedKdf = 'raw'
					this._cachedKeyId = currentKeyId
				}
				return { cached: res, currentKeyId, compoundKey: '' }
			}
			throw new Error(
				`[CNodeCryptoEncryptionProvider] AES-GCM-256 requires a 32-byte key. Received a Buffer of ${raw.length} bytes. Provide exactly 32 bytes or a string passphrase.`
			)
		}

		const kdf = (kdfOverride || options?.kdf || this._defaultKdf || 'pbkdf2').toLowerCase() as 'none' | 'pbkdf2' | 'hkdf'
		assertNodeKdfAllowed(kdf, isEncrypt, options, this._allowInsecureKdf, this.allowInsecureKdf)
		if (kdf === 'none') {
			console.warn('[CNodeCryptoEncryptionProvider] WARNING: Decrypting a legacy envelope with no KDF (raw SHA-256 key derivation). This is cryptographically weak. Migrate to pbkdf2 or hkdf.')
		}

		const targetIter = iterationsOverride || options?.kdfIterations
		const targetHash = options?.kdfHash
		const normalizedSalt = saltOverride
			? (typeof saltOverride === 'string' ? saltOverride : CKeyManager.toBase64(saltOverride))
			: undefined
		const matchesIter = !targetIter || (this._cachedIter !== undefined && targetIter === this._cachedIter)
		const matchesHash = !targetHash || (this._cachedHash !== undefined && targetHash.toLowerCase() === this._cachedHash.toLowerCase())
		const matchesKdf = this._cachedKdf !== undefined && kdf === this._cachedKdf.toLowerCase()
		const matchesSalt = !normalizedSalt || (this._cachedSalt !== undefined && normalizedSalt === this._cachedSalt)

		if (this._cachedKey && matchesSalt && !options?.kdfSalt && matchesKdf && matchesIter && matchesHash && this._cachedKeyId === currentKeyId) {
			return { cached: { key: this._cachedKey, salt: this._cachedSalt, kdf: this._cachedKdf, iter: this._cachedIter }, currentKeyId, compoundKey: '' }
		}

		if (!options?.kdfSalt) {
			const cached = getLruCacheEntry(this._keyringCache, currentKeyId)
			const cMatchesSalt = !normalizedSalt || (cached?.salt !== undefined && normalizedSalt === cached.salt)
			if (cached && cMatchesSalt && (!cached.kdf || cached.kdf.toLowerCase() === kdf) && (!targetIter || cached.iter === targetIter)) {
				return { cached, currentKeyId, compoundKey: '' }
			}
		}

		const s = saltOverride || options?.kdfSalt
		let compoundKey = ''
		if (s) {
			const saltBytes = CKeyManager.resolveSalt(s as any)
			const saltKey = Buffer.from(saltBytes.buffer, saltBytes.byteOffset, saltBytes.byteLength).toString('base64')
			const rawIter = iterationsOverride || options?.kdfIterations || this._kdfOptions?.iterations || DEFAULT_PBKDF2_ITERATIONS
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
				return { cached, currentKeyId, compoundKey }
			}
		}

		return { kdf, currentKeyId, compoundKey }
	}

	private _recordDerivedKey(
		res: ICachedNodeKeyEntry,
		currentKeyId: string,
		keyProvider: any,
		saltOverride: any,
		options?: IEncryptionContext
	): ICachedNodeKeyEntry {
		if (!saltOverride && !options?.kdfSalt) {
			this._setKeyringCached(currentKeyId, res)
			if (!keyProvider || keyProvider === this.defaultKey) {
				this._setPrimaryCached(res, currentKeyId, options)
			}
		}
		return res
	}

	private deriveKeySync(
		keyProvider?: TKeyProvider | IKeyPair | any,
		kdfOverride?: 'none' | 'pbkdf2' | 'hkdf',
		saltOverride?: string | Uint8Array | ArrayBuffer,
		options?: IEncryptionContext,
		iterationsOverride?: number,
		isEncrypt: boolean = false
	): ICachedNodeKeyEntry {
		const raw = this.resolveRawKeySync(keyProvider)
		const prep = this._resolveCachedOrRawBuffer(raw, keyProvider, kdfOverride, saltOverride, options, iterationsOverride, isEncrypt)
		if (prep.cached) return prep.cached

		const passphrase = raw as string
		const kdf = prep.kdf!
		let res: ICachedNodeKeyEntry

		if (kdf === 'pbkdf2') {
			const saltBytes = CKeyManager.resolveSalt((saltOverride || options?.kdfSalt || this._kdfOptions?.salt) as any)
			const saltBuf = Buffer.from(saltBytes.buffer, saltBytes.byteOffset, saltBytes.byteLength)
			const rawIter = iterationsOverride || options?.kdfIterations || this._kdfOptions?.iterations || DEFAULT_PBKDF2_ITERATIONS
			const maxAllowed = options?.maxAllowedIterations ?? this._maxAllowedIterations ?? DEFAULT_MAX_ALLOWED_ITERATIONS
			if (rawIter > maxAllowed) {
				throw new Error(`[CNodeCryptoEncryptionProvider] ERR_EXCESSIVE_KDF_ITERATIONS: PBKDF2 iterations (${rawIter}) exceed maximum allowed ceiling of ${maxAllowed}.`)
			}
			const iterations = Math.min(Math.max(rawIter, 1000), maxAllowed)
			if (prep.compoundKey) claimSaltDerivationSlotSync(options, prep.compoundKey)
			const hash = (options?.kdfHash || this._kdfOptions?.hash || 'SHA-256').toLowerCase().replace('-', '')
			const key = crypto.pbkdf2Sync(passphrase, saltBuf, iterations, 32, hash)
			res = this._recordDerivedKey({ key, salt: saltBuf.toString('base64'), kdf: 'PBKDF2', iter: iterations }, prep.currentKeyId, keyProvider, saltOverride, options)
		} else if (kdf === 'hkdf') {
			console.warn('[CNodeCryptoEncryptionProvider] ADVISORY: HKDF is designed for high-entropy input key material (IKM), not low-entropy human passphrases. Use "pbkdf2" for password-derived encryption.')
			const saltBytes = CKeyManager.resolveSalt((saltOverride || options?.kdfSalt || this._kdfOptions?.salt) as any)
			const saltBuf = Buffer.from(saltBytes.buffer, saltBytes.byteOffset, saltBytes.byteLength)
			const hash = (options?.kdfHash || this._kdfOptions?.hash || 'SHA-256').toLowerCase().replace('-', '')
			const info = resolveInfoBuffer(options?.info || this._kdfOptions?.info)
			const key = Buffer.from(crypto.hkdfSync(hash, passphrase, saltBuf, info, 32))
			res = this._recordDerivedKey({ key, salt: saltBuf.toString('base64'), kdf: 'HKDF' }, prep.currentKeyId, keyProvider, saltOverride, options)
		} else {
			if ((!keyProvider || keyProvider === this.defaultKey) && this._cachedKey && this._cachedKdf === 'none' && this._cachedKeyId === prep.currentKeyId) {
				return { key: this._cachedKey, kdf: 'none' }
			}
			const key = crypto.createHash('sha256').update(passphrase, 'utf8').digest()
			res = { key, kdf: 'none' }
			this._setKeyringCached(prep.currentKeyId, res)
			if (!keyProvider || keyProvider === this.defaultKey) {
				this._cachedKey = key
				this._cachedKdf = 'none'
				this._cachedKeyId = prep.currentKeyId
			}
		}

		if (prep.compoundKey) {
			insertWithSaltLruEviction(this._decryptSaltCache, prep.compoundKey, res, k => this.isKeyRetained(k))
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
	): Promise<ICachedNodeKeyEntry> {
		const raw = await this.resolveRawKeyAsync(keyProvider)
		const prep = this._resolveCachedOrRawBuffer(raw, keyProvider, kdfOverride, saltOverride, options, iterationsOverride, isEncrypt)
		if (prep.cached) return prep.cached

		if (prep.compoundKey) {
			const inFlight = this._inFlightSaltDerivations.get(prep.compoundKey)
			if (inFlight) return await inFlight
		}

		const passphrase = raw as string
		const kdf = prep.kdf!

		const executeDerivation = async (): Promise<ICachedNodeKeyEntry> => {
			if (kdf === 'pbkdf2') {
				const saltBytes = CKeyManager.resolveSalt((saltOverride || options?.kdfSalt || this._kdfOptions?.salt) as any)
				const saltBuf = Buffer.from(saltBytes.buffer, saltBytes.byteOffset, saltBytes.byteLength)
				const rawIter = iterationsOverride || options?.kdfIterations || this._kdfOptions?.iterations || DEFAULT_PBKDF2_ITERATIONS
				const maxAllowed = options?.maxAllowedIterations ?? this._maxAllowedIterations ?? DEFAULT_MAX_ALLOWED_ITERATIONS
				if (rawIter > maxAllowed) {
					throw new Error(`[CNodeCryptoEncryptionProvider] ERR_EXCESSIVE_KDF_ITERATIONS: PBKDF2 iterations (${rawIter}) exceed maximum allowed ceiling of ${maxAllowed}.`)
				}
				const iterations = Math.min(Math.max(rawIter, 1000), maxAllowed)
				const hash = (options?.kdfHash || this._kdfOptions?.hash || 'SHA-256').toLowerCase().replace('-', '')
				const key = await new Promise<Buffer>((resolve, reject) => {
					crypto.pbkdf2(passphrase, saltBuf, iterations, 32, hash, (err, derived) => (err ? reject(err) : resolve(derived)))
				})
				return this._recordDerivedKey({ key, salt: saltBuf.toString('base64'), kdf: 'PBKDF2', iter: iterations }, prep.currentKeyId, keyProvider, saltOverride, options)
			}

			if (kdf === 'hkdf') {
				console.warn('[CNodeCryptoEncryptionProvider] ADVISORY: HKDF is designed for high-entropy input key material (IKM), not low-entropy human passphrases. Use "pbkdf2" for password-derived encryption.')
				const saltBytes = CKeyManager.resolveSalt((saltOverride || options?.kdfSalt || this._kdfOptions?.salt) as any)
				const saltBuf = Buffer.from(saltBytes.buffer, saltBytes.byteOffset, saltBytes.byteLength)
				const hash = (options?.kdfHash || this._kdfOptions?.hash || 'SHA-256').toLowerCase().replace('-', '')
				const info = resolveInfoBuffer(options?.info || this._kdfOptions?.info)
				const key = await new Promise<Buffer>((resolve, reject) => {
					crypto.hkdf(hash, passphrase, saltBuf, info, 32, (err, derived) => (err ? reject(err) : resolve(Buffer.from(derived))))
				})
				return this._recordDerivedKey({ key, salt: saltBuf.toString('base64'), kdf: 'HKDF' }, prep.currentKeyId, keyProvider, saltOverride, options)
			}

			if ((!keyProvider || keyProvider === this.defaultKey) && this._cachedKey && this._cachedKdf === 'none' && this._cachedKeyId === prep.currentKeyId) {
				return { key: this._cachedKey, kdf: 'none' }
			}
			const key = crypto.createHash('sha256').update(passphrase, 'utf8').digest()
			const res = { key, kdf: 'none' }
			this._setKeyringCached(prep.currentKeyId, res)
			if (!keyProvider || keyProvider === this.defaultKey) {
				this._cachedKey = key
				this._cachedKdf = 'none'
				this._cachedKeyId = prep.currentKeyId
			}
			return res
		}

		if (prep.compoundKey) {
			const inFlightPromise = kdf === 'pbkdf2'
				? acquireSaltDerivationSlot(options, prep.compoundKey, executeDerivation)
				: executeDerivation()
			this._inFlightSaltDerivations.set(prep.compoundKey, inFlightPromise)
			try {
				const res = await inFlightPromise
				insertWithSaltLruEviction(this._decryptSaltCache, prep.compoundKey, res, k => this.isKeyRetained(k))
				return res
			} finally {
				this._inFlightSaltDerivations.delete(prep.compoundKey)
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

	protected override _assertSupportedEnvelopeAlgorithm(alg?: string): void {
		if (alg && alg !== 'AES-GCM') {
			throw new Error(`[CNodeCryptoEncryptionProvider] Unsupported or mismatched algorithm: expected 'AES-GCM', got '${alg}'`)
		}
	}

	private _validateDecryptPreconditions(payload: IEncryptedPayload, options?: IEncryptionContext): void {
		const metaErr = this._validateEnvelopeMetadata(payload, options)
		if (metaErr) throw metaErr
		this._assertSupportedEnvelopeAlgorithm(payload.alg)
		if (!payload.iv) {
			throw new Error('[CNodeCryptoEncryptionProvider] Decryption rejected: missing IV in envelope')
		}
	}

	private _decryptEnvelopeSyncWithAadFallback(
		payload: IEncryptedPayload,
		key: Buffer,
		options?: IEncryptionContext
	): any {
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
		} catch (firstErr: any) {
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
	): any {
		try {
			return this._decryptEnvelopeSyncWithAadFallback(fieldPayload, derivedKey, boundOptions)
		} catch (err: any) {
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

	encryptValueSync(data: any, options?: IEncryptionContext): IEncryptedPayload {
		const resolvedOptions = this._resolveOutboundKeyringOptions(options)
		const derived = this.deriveKeySync(
			resolvedOptions?.key,
			resolvedOptions?.kdf as any,
			resolvedOptions?.kdfSalt,
			resolvedOptions,
			undefined,
			true
		)
		try {
			const kid = resolvedOptions?.kid || resolvedOptions?.keyId || this.activeKid || this._configuredKid
			const plaintextBytes = serializePlaintextToBytes(data)
			const aadBytes = aadToBytes(this._resolveEffectiveAad(resolvedOptions, false))
			return sealNodeAesGcmEnvelope(plaintextBytes, derived, aadBytes, kid, CNodeCryptoEncryptionProvider.randomBytes)
		} finally {
			if (!this.isKeyRetained(derived.key)) derived.key.fill(0)
		}
	}

	decryptValueSync(payload: IEncryptedPayload, options?: IEncryptionContext): any {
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
		} catch (err: any) {
			throw normalizeDecryptError(err, 'CNodeCryptoEncryptionProvider')
		}
	}

	encryptSync(data: any, options?: IEncryptionContext): any {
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
					? { ...data }
					: data
			}
			if (!(options as any)?._warmed) this.warmupKeySync(options)
			const result: Record<string, any> = { ...data }
			for (const field of keysToEncrypt) {
				safeSetProperty(result, field, this.encryptValueSync(result[field], this._bindFieldAad(data, field, options)))
			}
			return result
		}

		return this.encryptValueSync(data, options)
	}

	private _decryptRowSync(
		item: any,
		options: IEncryptionContext | undefined,
		rowIndex: number | undefined,
		keyCache: Map<string, Buffer>
	): any {
		if (item === undefined || item === null) return item
		if (this.isEncrypted(item)) {
			const envelopeKey = this._resolveDecryptionKeyForEnvelope(item, options)
			const envelopeOptions = envelopeKey !== options?.key ? { ...options, key: envelopeKey } : options
			try {
				return this.decryptValueSync(item, envelopeOptions)
			} catch (err: any) {
				return this._handleDecryptError(err, item, '', item, rowIndex, envelopeOptions)
			}
		}

		if (typeof item === 'object' && !(item instanceof Uint8Array) && !(item instanceof ArrayBuffer) && !Buffer.isBuffer(item)) {
			const prepared = prepareRecordForDecrypt(item, options, v => this.isEncrypted(v), 'CNodeCryptoEncryptionProvider')
			if (prepared.emptyStrictError) {
				return this._handleDecryptError(prepared.emptyStrictError, item, '', item, rowIndex, options)
			}

			const { keysToDecrypt, strictViolationKeys } = prepared
			if (keysToDecrypt.length === 0 && strictViolationKeys.length === 0) {
				return item
			}

			const result = clonePreservingProto(item)
			for (const key of strictViolationKeys) {
				const err = new Error(`[CNodeCryptoEncryptionProvider] Strict decryption violation: field '${key}' contains unencrypted plaintext.`)
				safeSetProperty(result, key, this._handleDecryptError(err, result, key, item[key], rowIndex, options))
			}

			for (const key of keysToDecrypt) {
				const fieldPayload = result[key]
				const envelopeKey = this._resolveDecryptionKeyForEnvelope(fieldPayload, options)
				const baseOptions = envelopeKey !== options?.key ? { ...options, key: envelopeKey } : options
				const boundOptions = this._bindFieldAad(item, key, baseOptions)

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
				} catch (err: any) {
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

	decryptSync(payload: any, options?: IEncryptionContext): any {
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

	encryptFieldsSync(data: any, fields: string[]): any { return this.encryptSync(data, { fields }) }
	decryptFieldsSync(data: any, fields: string[], options?: IEncryptionContext): any { return this.decryptSync(data, { ...options, fields }) }
	async encryptFields(data: any, fields: string[]): Promise<any> { return this.encrypt(data, { fields }) }
	async decryptFields(data: any, fields: string[], options?: IEncryptionContext): Promise<any> { return this.decrypt(data, { ...options, fields }) }

	protected override async _resolveEncryptKeyMaterial(options?: IEncryptionContext): Promise<ICachedNodeKeyEntry> {
		return this.deriveKeyAsync(options?.key, options?.kdf as any, options?.kdfSalt, options, undefined, true)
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
		return sealNodeAesGcmEnvelope(plaintextBytes, derived, aadBytes, kid, CNodeCryptoEncryptionProvider.randomBytes)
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
