import type {
	IEncryptionProvider,
	IEncryptedPayload,
	IEncryptionContext,
	IKeyPair,
	TKeyProvider,
	TRawKey
} from './types'
import { safeSetProperty } from './cryptoUtils'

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
			if ((options?.fields && options.fields.length > 0) || options?.valueEncryption === true) {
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
					return { ...data }
				}
				if (!(options as any)?._warmed) {
					await this.warmupKey(options)
				}
				const result = { ...data }
				const entries = await Promise.all(
					fieldsToEncrypt.map(async field => [field, await this.encryptValue(result[field], options)] as const)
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
					keysToEncrypt.map(async key => [key, await this.encryptValue(result[key], options)] as const)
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
	async decrypt(payload: any, options?: IEncryptionContext): Promise<any> {
		if (payload === undefined || payload === null) return payload

		// 1. Single encrypted envelope
		if (this.isEncrypted(payload)) {
			return this.decryptValue(payload, options)
		}

		// 2. Array of items (e.g. table rows)
		if (Array.isArray(payload)) {
			return Promise.all(payload.map(item => this.decrypt(item, options)))
		}

		// 3. Object containing encrypted values / fields
		if (typeof payload === 'object' && !ArrayBuffer.isView(payload) && !(payload instanceof ArrayBuffer)) {
			const result: Record<string, any> = { ...payload }
			const targetKeys = (options?.fields && options.fields.length > 0)
				? options.fields.filter(f => Object.prototype.hasOwnProperty.call(result, f))
				: Object.keys(result)

			const keysToDecrypt = targetKeys.filter(key => this.isEncrypted(result[key]))
			if (keysToDecrypt.length === 0) {
				return payload
			}
			const entries = await Promise.all(
				keysToDecrypt.map(async key => [key, await this.decryptValue(result[key], options)] as const)
			)
			for (const [key, decryptedVal] of entries) {
				safeSetProperty(result, key, decryptedVal)
			}
			return result
		}

		return payload
	}
}

