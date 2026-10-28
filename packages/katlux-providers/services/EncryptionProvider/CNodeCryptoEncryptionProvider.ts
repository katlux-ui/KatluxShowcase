import * as crypto from 'node:crypto'
import type {
	IEncryptedPayload,
	IEncryptionContext,
	TKeyProvider,
	IKeyPair,
	IKDFOptions
} from './types'
import { AEncryptionProvider } from './AEncryptionProvider'
import { CKeyManager } from './CKeyManager'
import { safeSetProperty, getSafeKeyIdentifier, isAuthOrDecryptionError } from './cryptoUtils'

export interface ICNodeCryptoOptions {
	kdf?: 'none' | 'pbkdf2' | 'hkdf'
	kdfIterations?: number
	kdfHash?: 'SHA-256' | 'SHA-512'
	kdfSalt?: string | Uint8Array | ArrayBuffer
	info?: string | Uint8Array | ArrayBuffer
	kid?: string
	keyId?: string
	keys?: Record<string, TKeyProvider | IKeyPair>
	activeKid?: string
	allowedKids?: string[]
	hmacKey?: TKeyProvider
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
	private _defaultKdf: 'none' | 'pbkdf2' | 'hkdf' = 'pbkdf2'
	private _kdfOptions?: IKDFOptions
	private _cachedKey?: Buffer
	private _cachedSalt?: string
	private _cachedKdf?: string
	private _cachedIter?: number
	private _cachedHash?: string
	private _cachedKeyId?: string
	private _configuredKid?: string
	private _keyringCache: Map<string, { key: Buffer; salt?: string; kdf?: string; iter?: number }> = new Map()

	private isKeyRetained(key: Buffer): boolean {
		if (key === this._cachedKey) return true
		for (const entry of this._keyringCache.values()) {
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
		this._cachedSalt = undefined
		this._cachedKdf = undefined
		this._cachedIter = undefined
		this._cachedHash = undefined
		this._cachedKeyId = undefined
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

	private deriveKeySync(
		keyProvider?: TKeyProvider | IKeyPair | any,
		kdfOverride?: 'none' | 'pbkdf2' | 'hkdf',
		saltOverride?: string | Uint8Array | ArrayBuffer,
		options?: IEncryptionContext,
		iterationsOverride?: number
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

		if (kdf === 'pbkdf2') {
			const s = saltOverride || options?.kdfSalt || this._kdfOptions?.salt
			const saltBytes = CKeyManager.resolveSalt(s as any)
			const saltBuf = Buffer.from(saltBytes.buffer, saltBytes.byteOffset, saltBytes.byteLength)

			const rawIter = iterationsOverride || options?.kdfIterations || this._kdfOptions?.iterations || 310_000
			const iterations = Math.min(Math.max(rawIter, 1000), 600_000)
			const hash = (options?.kdfHash || this._kdfOptions?.hash || 'SHA-256').toLowerCase().replace('-', '')
			const key = crypto.pbkdf2Sync(passphrase, saltBuf, iterations, 32, hash)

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
			const s = saltOverride || options?.kdfSalt || this._kdfOptions?.salt
			const saltBytes = CKeyManager.resolveSalt(s as any)
			const saltBuf = Buffer.from(saltBytes.buffer, saltBytes.byteOffset, saltBytes.byteLength)

			const hash = (options?.kdfHash || this._kdfOptions?.hash || 'SHA-256').toLowerCase().replace('-', '')
			const info = this.resolveInfoBuffer(options?.info || this._kdfOptions?.info)
			const key = Buffer.from(crypto.hkdfSync(hash, passphrase, saltBuf, info, 32))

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

		// 'none': SHA-256 digest
		if (kdf === 'none') {
			console.warn(
				'[CNodeCryptoEncryptionProvider] WARNING: Decrypting a legacy envelope with no KDF ' +
				'(raw SHA-256 key derivation). This is cryptographically weak. Migrate to pbkdf2 or hkdf.'
			)
		}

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

	private async deriveKeyAsync(
		keyProvider?: TKeyProvider | IKeyPair | any,
		kdfOverride?: 'none' | 'pbkdf2' | 'hkdf',
		saltOverride?: string | Uint8Array | ArrayBuffer,
		options?: IEncryptionContext,
		iterationsOverride?: number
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

		if (kdf === 'pbkdf2') {
			const s = saltOverride || options?.kdfSalt || this._kdfOptions?.salt
			const saltBytes = CKeyManager.resolveSalt(s as any)
			const saltBuf = Buffer.from(saltBytes.buffer, saltBytes.byteOffset, saltBytes.byteLength)

			const rawIter = iterationsOverride || options?.kdfIterations || this._kdfOptions?.iterations || 310_000
			const iterations = Math.min(Math.max(rawIter, 1000), 600_000)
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
			const s = saltOverride || options?.kdfSalt || this._kdfOptions?.salt
			const saltBytes = CKeyManager.resolveSalt(s as any)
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

		// 'none': SHA-256 digest
		if (kdf === 'none') {
			console.warn(
				'[CNodeCryptoEncryptionProvider] WARNING: Decrypting a legacy envelope with no KDF ' +
				'(raw SHA-256 key derivation). This is cryptographically weak. Migrate to pbkdf2 or hkdf.'
			)
		}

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
			options
		)

		try {
			const jsonString = JSON.stringify(data)
			const iv = crypto.randomBytes(12)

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

		const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv, { authTagLength: 16 })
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
					const fallbackDecipher = crypto.createDecipheriv('aes-256-gcm', key, iv, { authTagLength: 16 })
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
		if (payload.alg && payload.alg !== 'AES-GCM') {
			throw new Error(`[CNodeCryptoEncryptionProvider] Unsupported or mismatched algorithm: expected 'AES-GCM', got '${payload.alg}'`)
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

	decryptSync(payload: any, options?: IEncryptionContext): any {
		if (payload === undefined || payload === null) return payload

		if (this.isEncrypted(payload)) {
			const metaErr = this._validateEnvelopeMetadata(payload, options)
			if (metaErr) {
				return this._handleDecryptError(metaErr, payload, '', payload, undefined, options)
			}
			const envelopeKey = this._resolveDecryptionKeyForEnvelope(payload, options)
			return this.decryptValueSync(payload, { ...options, key: envelopeKey })
		}

		if (Array.isArray(payload)) {
			return payload.map(item => this.decryptSync(item, options))
		}

		if (typeof payload === 'object' && !(payload instanceof Uint8Array) && !(payload instanceof ArrayBuffer) && !Buffer.isBuffer(payload)) {
			const result: Record<string, any> = { ...payload }
			const targetKeys = (options?.fields && options.fields.length > 0)
				? options.fields.filter(f => Object.prototype.hasOwnProperty.call(result, f))
				: Object.keys(result)

			const keyCache = new Map<string, Buffer>()
			let mutated = false
			try {
				for (const key of targetKeys) {
					if (this.isEncrypted(result[key])) {
						const fieldPayload = result[key]
						const metaErr = this._validateEnvelopeMetadata(fieldPayload, options)
						if (metaErr) {
							return this._handleDecryptError(metaErr, result, key, fieldPayload, undefined, options)
						}
						const envelopeKey = this._resolveDecryptionKeyForEnvelope(fieldPayload, options)
						const salt = fieldPayload.salt || '__no_salt__'
						const memoKey = `${salt}:${fieldPayload.kid || ''}`
						let derivedKey = keyCache.get(memoKey)
						if (!derivedKey) {
							const kdfFromEnvelope = fieldPayload.kdf ? (fieldPayload.kdf.toLowerCase() as 'pbkdf2' | 'hkdf' | 'none') : 'none'
							const derived = this.deriveKeySync(
								envelopeKey,
								kdfFromEnvelope,
								fieldPayload.salt,
								options,
								fieldPayload.iter
							)
							derivedKey = derived.key
							keyCache.set(memoKey, derivedKey)
						}
						const boundOptions = this._bindFieldAad(payload, key, { ...options, key: envelopeKey })
						const hasBoundAad = boundOptions.aad !== options?.aad
						try {
							safeSetProperty(result, key, this.decryptCiphertextWithKey(fieldPayload, derivedKey, boundOptions))
						} catch (err: any) {
							if (!options?.strict && options?.bindRequestContextAad === true && (options?.url || options?.method) && isAuthOrDecryptionError(err)) {
								const legacyReqPart = `|req:${(options.method || 'POST').toUpperCase()}:${options.url || ''}`
								const legacyOptions = { ...boundOptions, aad: `${boundOptions.aad}`.replace(`|field:${key}`, `${legacyReqPart}|field:${key}`) }
								try {
									safeSetProperty(result, key, this.decryptCiphertextWithKey(fieldPayload, derivedKey, legacyOptions))
									mutated = true
									continue
								} catch {
									// continue to base fallback
								}
							}
							const canFallback = !options?.strict && hasBoundAad && (!options?.aadFields || options.aadFields.length === 0) && typeof options?.aad !== 'function'
							if (canFallback && isAuthOrDecryptionError(err)) {
								try {
									safeSetProperty(result, key, this.decryptCiphertextWithKey(fieldPayload, derivedKey, { ...options, key: envelopeKey }))
								} catch (fallbackErr) {
									throw fallbackErr
								}
							} else {
								throw err
							}
						}
						mutated = true
					}
				}
				return mutated ? result : payload
			} finally {
				for (const k of keyCache.values()) {
					if (!this.isKeyRetained(k)) {
						k.fill(0)
					}
				}
				keyCache.clear()
			}
		}

		return payload
	}

	encryptFieldsSync(data: any, fields: string[]): any {
		return this.encryptSync(data, { fields })
	}

	decryptFieldsSync(data: any, fields: string[]): any {
		return this.decryptSync(data, { fields })
	}

	async encryptFields(data: any, fields: string[]): Promise<any> {
		return this.encrypt(data, { fields })
	}

	async decryptFields(data: any, fields: string[]): Promise<any> {
		return this.decrypt(data, { fields })
	}

	// ── Asynchronous Methods (IEncryptionProvider contract) ──────────────────

	async encryptValue(data: any, options?: IEncryptionContext): Promise<IEncryptedPayload> {
		const { key, salt, kdf, iter } = await this.deriveKeyAsync(
			options?.key,
			options?.kdf as any,
			options?.kdfSalt,
			options
		)
		try {
			const jsonString = JSON.stringify(data)
			const iv = crypto.randomBytes(12)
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
		if (payload.alg && payload.alg !== 'AES-GCM') {
			throw new Error(`[CNodeCryptoEncryptionProvider] Unsupported or mismatched algorithm: expected 'AES-GCM', got '${payload.alg}'`)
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

	override async decrypt(payload: any, options?: IEncryptionContext): Promise<any> {
		if (payload === undefined || payload === null) return payload

		if (this.isEncrypted(payload)) {
			const metaErr = this._validateEnvelopeMetadata(payload, options)
			if (metaErr) {
				return this._handleDecryptError(metaErr, payload, '', payload, undefined, options)
			}
			const envelopeKey = this._resolveDecryptionKeyForEnvelope(payload, options)
			return this.decryptValue(payload, { ...options, key: envelopeKey })
		}

		if (Array.isArray(payload)) {
			return Promise.all(payload.map(item => this.decrypt(item, options)))
		}

		if (typeof payload === 'object' && !(payload instanceof Uint8Array) && !(payload instanceof ArrayBuffer) && !Buffer.isBuffer(payload)) {
			const result: Record<string, any> = { ...payload }
			const targetKeys = (options?.fields && options.fields.length > 0)
				? options.fields.filter(f => Object.prototype.hasOwnProperty.call(result, f))
				: Object.keys(result)

			const keyCache = new Map<string, Buffer>()
			let mutated = false
			try {
				for (const key of targetKeys) {
					if (this.isEncrypted(result[key])) {
						const fieldPayload = result[key]
						const metaErr = this._validateEnvelopeMetadata(fieldPayload, options)
						if (metaErr) {
							return this._handleDecryptError(metaErr, result, key, fieldPayload, undefined, options)
						}
						const envelopeKey = this._resolveDecryptionKeyForEnvelope(fieldPayload, options)
						const salt = fieldPayload.salt || '__no_salt__'
						const memoKey = `${salt}:${fieldPayload.kid || ''}`
						let derivedKey = keyCache.get(memoKey)
						if (!derivedKey) {
							const kdfFromEnvelope = fieldPayload.kdf ? (fieldPayload.kdf.toLowerCase() as 'pbkdf2' | 'hkdf' | 'none') : 'none'
							const derived = await this.deriveKeyAsync(
								envelopeKey,
								kdfFromEnvelope,
								fieldPayload.salt ? CKeyManager.fromBase64(fieldPayload.salt) : undefined,
								options,
								fieldPayload.iter
							)
							derivedKey = derived.key
							keyCache.set(memoKey, derivedKey)
						}
						const boundOptions = this._bindFieldAad(payload, key, { ...options, key: envelopeKey })
						const hasBoundAad = boundOptions.aad !== options?.aad
						try {
							safeSetProperty(result, key, this.decryptCiphertextWithKey(fieldPayload, derivedKey, boundOptions))
						} catch (err: any) {
							if (!options?.strict && options?.bindRequestContextAad === true && (options?.url || options?.method) && isAuthOrDecryptionError(err)) {
								const legacyReqPart = `|req:${(options.method || 'POST').toUpperCase()}:${options.url || ''}`
								const legacyOptions = { ...boundOptions, aad: `${boundOptions.aad}`.replace(`|field:${key}`, `${legacyReqPart}|field:${key}`) }
								try {
									safeSetProperty(result, key, this.decryptCiphertextWithKey(fieldPayload, derivedKey, legacyOptions))
									mutated = true
									continue
								} catch {
									// continue to base fallback
								}
							}
							const canFallback = !options?.strict && hasBoundAad && (!options?.aadFields || options.aadFields.length === 0) && typeof options?.aad !== 'function'
							if (canFallback && isAuthOrDecryptionError(err)) {
								try {
									safeSetProperty(result, key, this.decryptCiphertextWithKey(fieldPayload, derivedKey, { ...options, key: envelopeKey }))
								} catch (fallbackErr) {
									throw fallbackErr
								}
							} else {
								throw err
							}
						}
						mutated = true
					}
				}
				return mutated ? result : payload
			} finally {
				for (const k of keyCache.values()) {
					if (!this.isKeyRetained(k)) {
						k.fill(0)
					}
				}
				keyCache.clear()
			}
		}

		return payload
	}
}
