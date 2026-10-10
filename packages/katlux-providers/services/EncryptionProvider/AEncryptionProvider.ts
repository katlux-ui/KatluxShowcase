import type {
	IEncryptionProvider,
	IEncryptedPayload,
	IEncryptionContext,
	IKeyPair,
	TKeyProvider,
	TRawKey
} from './types'
import { safeSetProperty, isAuthOrDecryptionError, textDecoder } from './cryptoUtils'

/**
 * Foundational abstract base class for all Katlux encryption provider implementations.
 * Provides key storage, lifecycle management, reusable value-level traversal,
 * and enforces the isomorphic IEncryptionProvider contract.
 */
export abstract class AEncryptionProvider implements IEncryptionProvider {
	protected defaultKey?: TKeyProvider | IKeyPair

	constructor(key?: TKeyProvider | IKeyPair) {
		if (key !== undefined) {
			this.defaultKey = key
		}
	}

	/**
	 * Sets or updates the default secret key, CryptoKey, or async key provider function.
	 */
	setDefaultKey(key: TKeyProvider | IKeyPair): void {
		this.defaultKey = key || undefined
	}

	/**
	 * Retrieves the currently configured default key or key provider callback.
	 */
	getDefaultKey(): TKeyProvider | IKeyPair | undefined {
		return this.defaultKey
	}

	/**
	 * Pre-derives and caches the native CryptoKey for subsequent cryptographic operations.
	 * Subclasses should override this with a dedicated, non-side-effecting implementation.
	 */
	async warmupKey(_options?: IEncryptionContext): Promise<void> {
		// Default: no-op. Override in providers that maintain a key cache.
	}

	/**
	 * Resolves raw key from keyProvider callback or defaultKey.
	 */
	protected async resolveRawKey(keyProvider?: TKeyProvider | IKeyPair | any): Promise<TRawKey> {
		const target = keyProvider || this.defaultKey
		if (!target) {
			throw new Error(
				`[${this.constructor.name}] No encryption key or keyProvider was supplied. Key cannot be empty or undefined. ` +
				`A valid key must be supplied from your authentication or secret management system.`
			)
		}
		const rawKey = typeof target === 'function' ? await target() : target
		if (
			!rawKey ||
			(typeof rawKey === 'string' && rawKey.trim().length === 0) ||
			(typeof rawKey === 'object' && 'byteLength' in rawKey && (rawKey as any).byteLength === 0)
		) {
			throw new Error(
				`[${this.constructor.name}] No encryption key or keyProvider was supplied. Key provider resolved to empty or undefined key.`
			)
		}
		return rawKey
	}

	/**
	 * Checks whether the given payload is an encrypted envelope.
	 */
	static isEncrypted(payload: any): boolean {
		if (!payload || typeof payload !== 'object') return false
		return payload.__encrypted === true && typeof payload.ciphertext === 'string' && typeof payload.iv === 'string'
	}

	/**
	 * Checks whether the given payload is an encrypted envelope.
	 */
	isEncrypted(payload: any): boolean {
		return AEncryptionProvider.isEncrypted(payload)
	}

	/**
	 * Clears configured keys and cached cryptographic material from memory.
	 */
	clearKeys(): void {
		this.defaultKey = undefined
	}

	/**
	 * Alias for clearKeys() to conform with standard disposal patterns.
	 */
	dispose(): void {
		this.clearKeys()
	}

	/**
	 * ECMAScript Explicit Resource Management protocol (using / await using declarations).
	 */
	[Symbol.dispose](): void {
		this.dispose()
	}

	async [Symbol.asyncDispose](): Promise<void> {
		this.dispose()
	}

	/**
	 * Resolves effective Authenticated Additional Data (AAD) for the operation:
	 * 1. If options.bindRequestContextAad is explicitly false, returns options.aad directly without context binding.
	 * 2. When encrypting (isDecrypt=false): binds request context `req:${method}:${url}` only if options.bindRequestContextAad === true.
	 * 3. When decrypting (isDecrypt=true): derives request context `req:${method}:${url}` if url or method is provided.
	 * 4. If explicit options.aad is provided: combines with request context if bound, or returns options.aad directly.
	 * 5. Otherwise returns undefined.
	 */
	protected _resolveEffectiveAad(options?: IEncryptionContext, isDecrypt = false): string | Uint8Array | ArrayBuffer | undefined {
		if (!options) return undefined
		if (options.bindRequestContextAad === false) return options.aad

		const hasReqContext = Boolean(options.url || options.method)
		if (options.aad) {
			if (options.bindRequestContextAad === true && hasReqContext) {
				const m = (options.method || 'POST').toUpperCase()
				const u = options.url || ''
				const baseAad = typeof options.aad === 'string'
					? options.aad
					: (options.aad instanceof Uint8Array || options.aad instanceof ArrayBuffer)
						? textDecoder.decode(options.aad)
						: String(options.aad)
				return `${baseAad}|req:${m}:${u}`
			}
			return options.aad
		}

		const shouldBindReq = isDecrypt ? hasReqContext : (options.bindRequestContextAad === true && hasReqContext)
		if (shouldBindReq) {
			const m = (options.method || 'POST').toUpperCase()
			const u = options.url || ''
			return `req:${m}:${u}`
		}

		return undefined
	}

	/**
	 * Helper to deterministically bind record ID and field name into the AAD
	 * to prevent ciphertext swapping between fields or records.
	 */
	protected _bindFieldAad(data: any, field: string, options?: IEncryptionContext): IEncryptionContext {
		let baseAad = ''
		if (options?.aad) {
			if (typeof options.aad === 'string') baseAad = options.aad
			else if (options.aad instanceof Uint8Array || options.aad instanceof ArrayBuffer) {
				baseAad = textDecoder.decode(options.aad)
			} else {
				baseAad = String(options.aad)
			}
		}
		const recordId = data && typeof data === 'object' && (data.id !== undefined || data._id !== undefined)
			? String(data.id ?? data._id)
			: ''
		const recordPart = recordId ? `|record:${recordId}` : ''
		const reqPart = (options?.bindRequestContextAad === true && (options?.url || options?.method))
			? `|req:${(options.method || 'POST').toUpperCase()}:${options.url || ''}`
			: ''
		return {
			...options,
			aad: `aad:${baseAad}${recordPart}${reqPart}|field:${field}`
		}
	}

	/**
	 * Encrypts a single value (string, object, primitive) into an IEncryptedPayload envelope.
	 * Implemented by concrete cryptographic providers.
	 */
	abstract encryptValue(value: any, options?: IEncryptionContext): Promise<IEncryptedPayload>

	/**
	 * Decrypts a single IEncryptedPayload envelope back into its original plaintext.
	 * Implemented by concrete cryptographic providers.
	 */
	abstract decryptValue(payload: IEncryptedPayload, options?: IEncryptionContext): Promise<any>

	/**
	 * Top-level polymorphic encryption method.
	 * Automatically performs value-level encryption:
	 * - If data is an array of objects: recursively encrypts each row.
	 * - If data is an object: encrypts specified fields (or all values if valueEncryption is true),
	 *   preserving JSON object keys so backend APIs and ORMs can parse keys and perform upserts.
	 * - If data is a primitive or whole-payload envelope: encrypts as a single value.
	 */
	async encrypt(data: any, options?: IEncryptionContext): Promise<any> {
		if (data === undefined || data === null) return data
		if (this.isEncrypted(data)) return data

		// Whole-envelope encryption fallback if explicitly requested without field constraints
		if (options?.valueEncryption === false && (!options.fields || options.fields.length === 0)) {
			return this.encryptValue(data, options)
		}

		// 1. Array of items (e.g. table rows)
		if (Array.isArray(data)) {
			if (data.length === 0) return data
			if (options?.fields && options.fields.length > 0) {
				const fields = options.fields
				let hasUnencrypted = false
				for (let i = 0; i < data.length; i++) {
					const item = data[i]
					if (item && typeof item === 'object') {
						for (let f = 0; f < fields.length; f++) {
							const val = item[fields[f]]
							if (val !== undefined && val !== null && !this.isEncrypted(val)) {
								hasUnencrypted = true
								break
							}
						}
						if (hasUnencrypted) break
					}
				}
				if (!hasUnencrypted) {
					return data
				}
				await this.warmupKey(options)
				const itemOptions = { ...options, _warmed: true }
				return Promise.all(data.map(item => this.encrypt(item, itemOptions)))
			}
			if (options?.valueEncryption === true) {
				await this.warmupKey(options)
				const itemOptions = { ...options, _warmed: true }
				return Promise.all(data.map(item => this.encrypt(item, itemOptions)))
			}
			return this.encryptValue(data, options)
		}

		// 2. Object with fields or value-level encryption
		if (typeof data === 'object' && !ArrayBuffer.isView(data) && !(data instanceof ArrayBuffer)) {
			// Field-level encryption if specific fields are requested (strict whitelist)
			if (options?.fields && options.fields.length > 0) {
				const fieldsToEncrypt = options.fields.filter(
					field => Object.prototype.hasOwnProperty.call(data, field) &&
						data[field] !== undefined &&
						data[field] !== null &&
						!this.isEncrypted(data[field])
				)
				if (fieldsToEncrypt.length === 0) {
					return data
				}
				if (!(options as any)?._warmed) {
					await this.warmupKey(options)
				}
				const result = { ...data }
				const entries = await Promise.all(
					fieldsToEncrypt.map(async field => {
						const fieldOptions = this._bindFieldAad(data, field, options)
						return [field, await this.encryptValue(result[field], fieldOptions)] as const
					})
				)
				for (const [field, encryptedVal] of entries) {
					safeSetProperty(result, field, encryptedVal)
				}
				return result
			}

			// Value-level encryption preserving JSON object keys (when enabled)
			if (options?.valueEncryption === true) {
				const result: Record<string, any> = { ...data }
				const keysToEncrypt = Object.keys(result).filter(
					key => result[key] !== undefined && result[key] !== null && !this.isEncrypted(result[key])
				)
				if (keysToEncrypt.length === 0) {
					return result
				}
				if (!(options as any)?._warmed) {
					await this.warmupKey(options)
				}
				const entries = await Promise.all(
					keysToEncrypt.map(async key => {
						const fieldOptions = this._bindFieldAad(data, key, options)
						return [key, await this.encryptValue(result[key], fieldOptions)] as const
					})
				)
				for (const [key, encryptedVal] of entries) {
					safeSetProperty(result, key, encryptedVal)
				}
				return result
			}
		}

		// 3. Fallback: single value encryption (primitive or whole payload)
		return this.encryptValue(data, options)
	}

	/**
	 * Top-level polymorphic decryption method.
	 * Automatically performs value-level decryption:
	 * - If payload is an encrypted envelope: decrypts directly via decryptValue.
	 * - If payload is an array of objects: decrypts each row.
	 * - If payload is an object: decrypts any encrypted value cells across fields.
	 */
	/**
	 * Top-level polymorphic decryption method.
	 * Automatically performs value-level decryption:
	 * - If payload is an encrypted envelope: decrypts directly via decryptValue.
	 * - If payload is an array of objects: decrypts each row (batched with local memoization).
	 * - If payload is an object: decrypts any encrypted value cells across fields.
	 */
	async decrypt(payload: any, options?: IEncryptionContext): Promise<any> {
		if (payload === undefined || payload === null) return payload

		// 1. Single encrypted envelope
		if (this.isEncrypted(payload)) {
			return this.decryptValue(payload, options)
		}

		// 2. Array of items (e.g. table rows)
		if (Array.isArray(payload)) {
			if (payload.length === 0) return payload

			// Local memoization map scoped strictly to this operation (prevents cross-tenant leaks while deduplicating identical envelopes)
			const localMemo = new Map<string, Promise<any>>()

			const decryptRow = async (item: any) => {
				if (!item) return item
				if (this.isEncrypted(item)) {
					const ct = item.ciphertext
					const iv = item.iv || ''
					const aadPart = options?.aad ? (typeof options.aad === 'string' ? options.aad : '') : ''
					const memoKey = `${ct}:${iv}:${aadPart}`
					if (!localMemo.has(memoKey)) {
						localMemo.set(memoKey, this.decryptValue(item, options))
					}
					return localMemo.get(memoKey)!
				}

				if (typeof item === 'object' && !ArrayBuffer.isView(item) && !(item instanceof ArrayBuffer)) {
					const targetKeys = (options?.fields && options.fields.length > 0)
						? options.fields.filter(f => Object.prototype.hasOwnProperty.call(item, f))
						: Object.keys(item)
					const keysToDecrypt = targetKeys.filter(key => this.isEncrypted(item[key]))
					if (keysToDecrypt.length === 0) {
						return item
					}
					const proto = Object.getPrototypeOf(item)
					const result: Record<string, any> = proto && proto !== Object.prototype
						? Object.assign(Object.create(proto), item)
						: { ...item }

					await Promise.all(
						keysToDecrypt.map(async key => {
							const env = item[key]
							const boundOptions = this._bindFieldAad(item, key, options)
							const hasBoundAad = boundOptions.aad !== options?.aad
							const ct = env.ciphertext
							const iv = env.iv || ''
							const aadPart = boundOptions.aad ? (typeof boundOptions.aad === 'string' ? boundOptions.aad : '') : ''
							const memoKey = `${ct}:${iv}:${aadPart}`

							if (!localMemo.has(memoKey)) {
								const decryptPromise = this.decryptValue(env, boundOptions).catch(err => {
									if (hasBoundAad && isAuthOrDecryptionError(err)) {
										return this.decryptValue(env, options)
									}
									throw err
								})
								localMemo.set(memoKey, decryptPromise)
							}

							const decryptedVal = await localMemo.get(memoKey)!
							safeSetProperty(result, key, decryptedVal)
						})
					)
					return result
				}
				return item
			}

			if (payload.length <= 100) {
				return Promise.all(payload.map(decryptRow))
			}
			const batchSize = 1000
			const results = new Array(payload.length)
			for (let i = 0; i < payload.length; i += batchSize) {
				const end = Math.min(i + batchSize, payload.length)
				const chunk = payload.slice(i, end)
				const chunkRes = await Promise.all(chunk.map(decryptRow))
				for (let j = 0; j < chunkRes.length; j++) {
					results[i + j] = chunkRes[j]
				}
				if (end < payload.length && (i > 0 && i % 5000 === 0)) {
					await new Promise(r => setTimeout(r, 0))
				}
			}
			return results
		}

		// 3. Object containing encrypted values / fields
		if (typeof payload === 'object' && !ArrayBuffer.isView(payload) && !(payload instanceof ArrayBuffer)) {
			const targetKeys = (options?.fields && options.fields.length > 0)
				? options.fields.filter(f => Object.prototype.hasOwnProperty.call(payload, f))
				: Object.keys(payload)

			const keysToDecrypt = targetKeys.filter(key => this.isEncrypted(payload[key]))
			if (keysToDecrypt.length === 0) {
				return payload
			}
			const proto = Object.getPrototypeOf(payload)
			const result: Record<string, any> = proto && proto !== Object.prototype
				? Object.assign(Object.create(proto), payload)
				: { ...payload }
			const entries = await Promise.all(
				keysToDecrypt.map(async key => {
					const boundOptions = this._bindFieldAad(payload, key, options)
					const hasBoundAad = boundOptions.aad !== options?.aad
					try {
						return [key, await this.decryptValue(result[key], boundOptions)] as const
					} catch (err: any) {
						// Fallback for backwards compatibility with older ciphertexts lacking field AAD bindings
						if (hasBoundAad && isAuthOrDecryptionError(err)) {
							try {
								return [key, await this.decryptValue(result[key], options)] as const
							} catch (fallbackErr) {
								throw fallbackErr
							}
						}
						throw err
					}
				})
			)
			for (const [key, decryptedVal] of entries) {
				safeSetProperty(result, key, decryptedVal)
			}
			return result
		}

		return payload
	}
}

