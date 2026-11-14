import type {
	IEncryptionProvider,
	IEncryptedPayload,
	IEncryptionContext,
	IFieldEncryptionContext,
	IKeyPair,
	TKeyProvider,
	TRawKey,
	IDecryptErrorInfo,
	IBlindIndexOptions,
	TEncryptionAlgorithm
} from './types'
import {
	safeSetProperty,
	isAuthOrDecryptionError,
	textDecoder,
	getSubtleCrypto,
	areKeysIdentical,
	escapeAadComponent,
	attachSaltDerivationBudget,
	DEFAULT_MAX_ALLOWED_ITERATIONS
} from './cryptoUtils'
import { CKeyManager } from './CKeyManager'

/**
 * Foundational abstract base class for all Katlux encryption provider implementations.
 * Provides key storage, lifecycle management, reusable value-level traversal,
 * and enforces the isomorphic IEncryptionProvider contract.
 */
export abstract class AEncryptionProvider implements IEncryptionProvider {
	protected defaultKey?: TKeyProvider | IKeyPair
	protected _hmacKey?: TKeyProvider
	protected keys?: Record<string, TKeyProvider | IKeyPair>
	protected activeKid?: string
	protected allowedKids?: string[]
	protected defaultAllowedAlgorithms: TEncryptionAlgorithm[] = ['AES-GCM']
	protected allowInsecureKdf?: boolean
	protected maxAllowedIterations?: number
	protected maxSaltDerivations?: number

	constructor(
		key?: TKeyProvider | IKeyPair | any,
		options?: {
			keys?: Record<string, TKeyProvider | IKeyPair>
			activeKid?: string
			allowedKids?: string[]
			hmacKey?: TKeyProvider
			allowInsecureKdf?: boolean
			maxAllowedIterations?: number
			maxSaltDerivations?: number
			[key: string]: any
		}
	) {
		if (
			key &&
			typeof key === 'object' &&
			!('algorithm' in key) &&
			!('publicKey' in key) &&
			!ArrayBuffer.isView(key) &&
			!(key instanceof ArrayBuffer) &&
			(key.keys || key.activeKid || key.allowedKids)
		) {
			options = key
			key = undefined
		}
		if (key !== undefined) {
			this.defaultKey = key
		}
		if (options?.keys) {
			this.keys = options.keys
		}
		if (options?.activeKid) {
			this.activeKid = options.activeKid
		}
		if (options?.allowedKids) {
			this.allowedKids = options.allowedKids
		}
		if (options?.hmacKey) {
			const activeDataKey = (this.keys && this.activeKid ? this.keys[this.activeKid] : undefined) || this.defaultKey
			if (activeDataKey && areKeysIdentical(activeDataKey, options.hmacKey)) {
				throw new Error('[AEncryptionProvider] ERR_BIDX_KEY_REUSE_FORBIDDEN: Blind index hmacKey must not be identical to data encryption key.')
			}
			this._hmacKey = options.hmacKey
		}
		if (options?.allowInsecureKdf !== undefined) {
			this.allowInsecureKdf = options.allowInsecureKdf
		}
		if (options?.maxAllowedIterations !== undefined) {
			this.maxAllowedIterations = options.maxAllowedIterations
		}
		if (options?.maxSaltDerivations !== undefined) {
			this.maxSaltDerivations = options.maxSaltDerivations
		}
	}

	/**
	 * Sets or updates the default secret key, CryptoKey, or async key provider function.
	 */
	setDefaultKey(key: TKeyProvider | IKeyPair): void {
		if (key && this._hmacKey && areKeysIdentical(key, this._hmacKey)) {
			throw new Error('[AEncryptionProvider] ERR_BIDX_KEY_REUSE_FORBIDDEN: Blind index hmacKey must not be identical to data encryption key.')
		}
		this.defaultKey = key || undefined
	}

	/**
	 * Retrieves the currently configured default key or key provider callback.
	 */
	getDefaultKey(): TKeyProvider | IKeyPair | undefined {
		return this.defaultKey
	}

	/**
	 * Configures a keyring dictionary of keys with an optional active key identifier.
	 */
	setKeyring(keys: Record<string, TKeyProvider | IKeyPair>, activeKid?: string): void {
		this.keys = keys
		if (activeKid !== undefined) {
			this.activeKid = activeKid
		}
	}

	/**
	 * Retrieves the currently configured keyring dictionary.
	 */
	getKeyring(): Record<string, TKeyProvider | IKeyPair> | undefined {
		return this.keys
	}

	/**
	 * Sets the active Key Identifier (kid) to use for outbound encryption.
	 */
	setActiveKid(kid: string): void {
		this.activeKid = kid
	}

	/**
	 * Retrieves the active Key Identifier (kid).
	 */
	getActiveKid(): string | undefined {
		return this.activeKid
	}

	/**
	 * Sets or updates the dedicated HMAC key or key provider callback for blind indexing.
	 */
	setHmacKey(key: TKeyProvider): void {
		const activeDataKey = (this.keys && this.activeKid ? this.keys[this.activeKid] : undefined) || this.defaultKey
		if (key && activeDataKey && areKeysIdentical(activeDataKey, key)) {
			throw new Error('[AEncryptionProvider] ERR_BIDX_KEY_REUSE_FORBIDDEN: Blind index hmacKey must not be identical to data encryption key.')
		}
		this._hmacKey = key || undefined
	}

	/**
	 * Retrieves the currently configured HMAC key or key provider callback.
	 */
	getHmacKey(): TKeyProvider | undefined {
		return this._hmacKey
	}

	/**
	 * Computes a deterministic HMAC-SHA256 blind index hash for an arbitrary term.
	 * Requires a dedicated HMAC key configured via hmacKey or passed directly. Never falls back to the AES data key.
	 * Supports domain separation when options include field and/or type.
	 */
	async computeBlindIndex(
		value: any,
		hmacKeyOrOptions?: CryptoKey | TKeyProvider | IBlindIndexOptions,
		options?: IBlindIndexOptions
	): Promise<string> {
		if (value === null || value === undefined) return ''

		let actualHmacKey: CryptoKey | TKeyProvider | undefined
		let actualOptions: IBlindIndexOptions | undefined

		if (
			hmacKeyOrOptions &&
			typeof hmacKeyOrOptions === 'object' &&
			!('algorithm' in hmacKeyOrOptions) &&
			!(hmacKeyOrOptions instanceof Uint8Array) &&
			typeof hmacKeyOrOptions !== 'function' &&
			(
				'field' in hmacKeyOrOptions ||
				'type' in hmacKeyOrOptions ||
				'locale' in hmacKeyOrOptions ||
				'asciiFold' in hmacKeyOrOptions
			)
		) {
			actualOptions = hmacKeyOrOptions as IBlindIndexOptions
			actualHmacKey = undefined
		} else {
			actualHmacKey = hmacKeyOrOptions as CryptoKey | TKeyProvider | undefined
			actualOptions = options
		}

		const keyMaterial = actualHmacKey || this._hmacKey
		if (!keyMaterial) {
			throw new Error('[AEncryptionProvider] ERR_BIDX_MISSING_HMAC_KEY: computeBlindIndex requires a dedicated HMAC key. Configure hmacKey or pass a key directly.')
		}

		const activeDataKey = (this.keys && this.activeKid ? this.keys[this.activeKid] : undefined) || this.defaultKey
		if (activeDataKey && areKeysIdentical(activeDataKey, keyMaterial)) {
			throw new Error('[AEncryptionProvider] ERR_BIDX_KEY_REUSE_FORBIDDEN: Blind index hmacKey must not be identical to data encryption key.')
		}

		const importedHmacKey = await CKeyManager.deriveBlindIndexHmacKey(keyMaterial)
		return CKeyManager.computeBlindIndex(value, importedHmacKey, actualOptions)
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
		const target = keyProvider || (this.keys && this.activeKid ? this.keys[this.activeKid] : undefined) || this.defaultKey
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
		this.keys = undefined
		this.activeKid = undefined
		this.allowedKids = undefined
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
	 * Deterministically normalizes a request URL for AAD context binding:
	 * 1. Strips URL fragments / hash.
	 * 2. Normalizes protocol/host (lowercased, default ports 80/443 removed) if absolute URL.
	 * 3. Normalizes pathname (collapses duplicate slashes, strips trailing slash unless root '/').
	 * 4. Filters out transient cache-busting, tracking, and analytics query parameters (e.g. `utm_*`, `_t`, `fbclid`, `gclid`).
	 * 5. Lexicographically sorts query parameters deterministically by key, then value.
	 */
	static normalizeUrl(rawUrl?: string): string {
		if (!rawUrl || typeof rawUrl !== 'string') return ''

		const trimmed = rawUrl.trim()
		if (!trimmed) return ''

		// 1. Strip hash fragment
		const [withoutHash] = trimmed.split('#')

		let origin = ''
		let pathnameAndQuery = withoutHash

		// 2. Extract protocol & host if absolute URL
		const protocolMatch = withoutHash.match(/^([a-z][a-z0-9+.-]*:\/\/)([^/?#]+)(.*)$/i)
		if (protocolMatch) {
			const scheme = protocolMatch[1].toLowerCase()
			let host = protocolMatch[2].toLowerCase()
			if (scheme === 'http://' && host.endsWith(':80')) {
				host = host.slice(0, -3)
			} else if (scheme === 'https://' && host.endsWith(':443')) {
				host = host.slice(0, -4)
			}
			origin = `${scheme}${host}`
			pathnameAndQuery = protocolMatch[3] || '/'
		}

		// 3. Separate pathname and query string
		const qIndex = pathnameAndQuery.indexOf('?')
		let pathname = qIndex >= 0 ? pathnameAndQuery.slice(0, qIndex) : pathnameAndQuery
		const queryString = qIndex >= 0 ? pathnameAndQuery.slice(qIndex + 1) : ''

		if (!pathname.startsWith('/') && (origin || pathname.length > 0)) {
			pathname = '/' + pathname
		}

		// Collapse multiple consecutive slashes
		pathname = pathname.replace(/\/+/g, '/')

		// Strip trailing slash unless root '/'
		if (pathname.length > 1 && pathname.endsWith('/')) {
			pathname = pathname.slice(0, -1)
		}

		// 4. Normalize query parameters deterministically
		let normalizedQuery = ''
		if (queryString) {
			const searchParams = new URLSearchParams(queryString)
			const TRANSIENT_TRACKING_PARAMS = new Set([
				'_t', '_', 'timestamp', 'cb', 'nocache', '_ts',
				'gclid', 'gbraid', 'wbraid', '_ga', '_gl',
				'fbclid', 'msclkid', 'twclid', 'yclid',
				'mc_cid', 'mc_eid', 'igshid', 'srsltid'
			])

			const entries: [string, string][] = []
			for (const [key, value] of searchParams.entries()) {
				const lowerKey = key.toLowerCase()
				if (TRANSIENT_TRACKING_PARAMS.has(lowerKey) || lowerKey.startsWith('utm_')) {
					continue
				}
				entries.push([key, value])
			}

			entries.sort((a, b) => {
				const keyComp = a[0].localeCompare(b[0])
				if (keyComp !== 0) return keyComp
				return a[1].localeCompare(b[1])
			})

			if (entries.length > 0) {
				const sortedParams = new URLSearchParams()
				for (const [k, v] of entries) {
					sortedParams.append(k, v)
				}
				normalizedQuery = '?' + sortedParams.toString()
			}
		}

		return `${origin}${pathname}${normalizedQuery}`
	}

	protected _normalizeUrl(rawUrl?: string): string {
		return AEncryptionProvider.normalizeUrl(rawUrl)
	}

	/**
	 * Resolves effective Authenticated Additional Data (AAD) for the operation:
	 * 1. If options.bindRequestContextAad is explicitly false, returns options.aad directly without context binding.
	 * 2. When encrypting or decrypting: binds request context `req:${method}:${normalizedUrl}` only if options.bindRequestContextAad === true.
	 * 3. If explicit options.aad is provided: combines with request context if bound, or returns options.aad directly.
	 * 4. Otherwise returns undefined.
	 */
	protected _resolveEffectiveAad(options?: IEncryptionContext, isDecrypt = false): string | Uint8Array | ArrayBuffer | undefined {
		if (!options) return undefined

		let rawAad = options.aad
		if (typeof rawAad === 'function') {
			rawAad = rawAad(undefined, '')
		}
		if (rawAad === undefined && options.baseAad) {
			rawAad = options.baseAad
		}

		if (options.bindRequestContextAad === false) return rawAad

		const hasReqContext = Boolean(options.url || options.method)
		if (rawAad) {
			if (options.bindRequestContextAad === true && hasReqContext) {
				const m = (options.method || 'POST').toUpperCase()
				const u = this._normalizeUrl(options.url)
				const baseAad = typeof rawAad === 'string'
					? rawAad
					: (rawAad instanceof Uint8Array || rawAad instanceof ArrayBuffer)
						? textDecoder.decode(rawAad)
						: String(rawAad)
				if (baseAad.includes(`|req:${m}:${u}`)) {
					return baseAad
				}
				return `${baseAad}|req:${m}:${u}`
			}
			return rawAad
		}

		const shouldBindReq = options.bindRequestContextAad === true && hasReqContext
		if (shouldBindReq) {
			const m = (options.method || 'POST').toUpperCase()
			const u = this._normalizeUrl(options.url)
			return `req:${m}:${u}`
		}

		return undefined
	}

	/**
	 * Helper to deterministically bind record ID, contextual sibling fields (aadFields),
	 * dynamic AAD callbacks, and field name into the AAD to prevent ciphertext swapping
	 * between fields, records, or parent entities.
	 */
	protected _bindFieldAad(data: any, field: string, options?: IEncryptionContext): IEncryptionContext {
		let baseAad = ''
		if (options?.baseAad) {
			baseAad = options.baseAad
		}
		if (options?.aad) {
			if (typeof options.aad === 'function') {
				const dynamicRes = options.aad(data, field)
				if (typeof dynamicRes === 'string') {
					baseAad = baseAad ? `${baseAad}|${dynamicRes}` : dynamicRes
				} else if (dynamicRes instanceof Uint8Array || dynamicRes instanceof ArrayBuffer) {
					const decoded = textDecoder.decode(dynamicRes)
					baseAad = baseAad ? `${baseAad}|${decoded}` : decoded
				} else if (dynamicRes !== undefined && dynamicRes !== null) {
					const str = String(dynamicRes)
					baseAad = baseAad ? `${baseAad}|${str}` : str
				}
			} else if (typeof options.aad === 'string') {
				baseAad = baseAad ? `${baseAad}|${options.aad}` : options.aad
			} else if (options.aad instanceof Uint8Array || options.aad instanceof ArrayBuffer) {
				const decoded = textDecoder.decode(options.aad)
				baseAad = baseAad ? `${baseAad}|${decoded}` : decoded
			} else {
				const str = String(options.aad)
				baseAad = baseAad ? `${baseAad}|${str}` : str
			}
		}

		const recordId = data && typeof data === 'object' && (data.id !== undefined || data._id !== undefined)
			? String(data.id ?? data._id)
			: ''
		const recordPart = recordId ? `|record:${escapeAadComponent(recordId)}` : ''

		let contextPart = ''
		if (options?.aadFields && options.aadFields.length > 0 && data && typeof data === 'object') {
			const sortedFields = [...options.aadFields].sort()
			const parts: string[] = []
			for (const f of sortedFields) {
				const val = data[f]
				let serializedVal = ''
				if (val === null) {
					serializedVal = 'null'
				} else if (val !== undefined) {
					serializedVal = typeof val === 'object' ? JSON.stringify(val) : String(val)
				}
				parts.push(`${escapeAadComponent(f)}=${escapeAadComponent(serializedVal)}`)
			}
			contextPart = `|ctx:${parts.join(',')}`
		}

		return {
			...options,
			bindRequestContextAad: false,
			aad: `aad:${baseAad}${recordPart}${contextPart}|field:${escapeAadComponent(field)}`
		}
	}

	/**
	 * Validates envelope metadata against algorithm whitelists and key identifiers (kid).
	 * In strict mode, allowedAlgorithms defaults to ['AES-GCM'].
	 */
	protected _validateEnvelopeMetadata(payload: any, options?: IEncryptionContext): Error | undefined {
		if (!payload || typeof payload !== 'object') return undefined

		if (options?.strict) {
			const expectedAad = Boolean(
				options.aad !== undefined ||
				options.baseAad !== undefined ||
				options.bindRequestContextAad === true ||
				(options.aadFields && options.aadFields.length > 0)
			)
			if (expectedAad && payload.aad === false) {
				return new Error(`[AEncryptionProvider] ERR_STRICT_AAD_VIOLATION: Envelope explicitly specifies aad=false but AAD is required under strict mode.`)
			}
		}

		const allowedAlgorithms = options?.allowedAlgorithms ?? (options?.strict ? this.defaultAllowedAlgorithms : undefined)
		if (allowedAlgorithms && allowedAlgorithms.length > 0) {
			const alg = payload.alg
			if (!alg || !allowedAlgorithms.includes(alg)) {
				return new Error(`[AEncryptionProvider] Algorithm mismatch: algorithm '${alg || 'unknown'}' is not in allowedAlgorithms.`)
			}
		}

		const effectiveKeys = options?.keys || this.keys
		const effectiveAllowedKids = options?.allowedKids || this.allowedKids
		const allowedKids = effectiveAllowedKids ?? (effectiveKeys ? Object.keys(effectiveKeys) : undefined)
		if (allowedKids && allowedKids.length > 0) {
			if (payload.kid && !allowedKids.includes(payload.kid)) {
				return new Error(`[AEncryptionProvider] Unauthorized key: kid '${payload.kid}' is not in allowedKids.`)
			}
			if (options?.strict && !payload.kid) {
				return new Error(`[AEncryptionProvider] Unauthorized key: missing kid in envelope while allowedKids is enforced under strict mode.`)
			}
		}

		const maxAllowedIterations = options?.maxAllowedIterations ?? this.maxAllowedIterations ?? DEFAULT_MAX_ALLOWED_ITERATIONS
		if (typeof payload.iter === 'number' && payload.iter > maxAllowedIterations) {
			return new Error(`[AEncryptionProvider] ERR_EXCESSIVE_KDF_ITERATIONS: Envelope specifies ${payload.iter} iterations, exceeding the maximum allowed ceiling of ${maxAllowedIterations}.`)
		}

		if (options?.strict && !options?.allowInsecureKdf && !this.allowInsecureKdf) {
			const isAsymmetric = Boolean(
				payload.wrappedKey ||
				payload.epk ||
				(typeof payload.alg === 'string' && (payload.alg.startsWith('RSA') || payload.alg.startsWith('ECDH')))
			)
			if (!isAsymmetric) {
				const kdf = payload.kdf ? String(payload.kdf).toLowerCase() : undefined
				const activeKey = this._resolveDecryptionKeyForEnvelope(payload, options) || (this as any)._cachedKey
				const isHighEntropyKey = this._isRawKeyOrCryptoKey(activeKey)

				if (kdf === 'none') {
					return new Error(`[AEncryptionProvider] ERR_INSECURE_KDF: Envelope with kdf: "none" is rejected under strict mode. Set allowInsecureKdf: true to permit insecure raw SHA-256 KDF.`)
				}

				if (!kdf && !isHighEntropyKey) {
					return new Error(`[AEncryptionProvider] ERR_INSECURE_KDF: Envelope with kdf: "none" (or missing kdf) is rejected under strict mode. Set allowInsecureKdf: true to permit insecure raw SHA-256 KDF.`)
				}
			}
		}

		return undefined
	}

	/**
	 * Detects whether a supplied key is a high-entropy raw symmetric key (32 bytes) or a WebCrypto CryptoKey instance.
	 * Raw symmetric keys and CryptoKeys do not require or use KDF derivation.
	 */
	protected _isRawKeyOrCryptoKey(key: any): boolean {
		if (!key) return false
		if (typeof CryptoKey !== 'undefined' && key instanceof CryptoKey) return true
		if (typeof key === 'object') {
			if ('algorithm' in key || key.type === 'secret' || key.type === 'public' || key.type === 'private') return true
			if ('privateKey' in key || 'publicKey' in key) {
				return this._isRawKeyOrCryptoKey(key.privateKey || key.publicKey)
			}
		}
		if (key instanceof ArrayBuffer && key.byteLength === 32) return true
		if (ArrayBuffer.isView(key) && key.byteLength === 32) return true
		if (typeof key === 'function') {
			try {
				const evaluated = key()
				if (evaluated && typeof evaluated === 'object' && !('then' in evaluated)) {
					return this._isRawKeyOrCryptoKey(evaluated)
				}
			} catch {
				// ignore
			}
		}
		return false
	}

	/**
	 * Identifies record fields that violate strict decryption rules by containing unencrypted plaintext.
	 * Respects explicit unencryptedFields whitelisting and excludes internal metadata fields.
	 */
	protected _resolveStrictViolationKeys(
		record: Record<string, any>,
		targetKeys: string[],
		options?: IEncryptionContext
	): string[] {
		if (!options?.strict) {
			return []
		}
		const unencryptedWhitelist = new Set(options.unencryptedFields || [])
		return targetKeys.filter(key =>
			key !== '__decryptErrors' &&
			key !== '__encrypted' &&
			record[key] !== undefined &&
			record[key] !== null &&
			!this.isEncrypted(record[key]) &&
			!unencryptedWhitelist.has(key)
		)
	}

	/**
	 * Normalizes encryption options with active keyring parameters:
	 * If `keys` and `activeKid` are configured, selects `key = keys[activeKid]` and sets `kid = activeKid`.
	 */
	protected _resolveOutboundKeyringOptions(options?: IEncryptionContext): IEncryptionContext {
		const effectiveKeys = options?.keys || this.keys
		const effectiveActiveKid = options?.activeKid || (options?.kid ? options.kid : this.activeKid)
		let effectiveKey = options?.key
		let effectiveKid = options?.kid || effectiveActiveKid

		if (effectiveKeys && effectiveActiveKid) {
			if (effectiveKeys[effectiveActiveKid]) {
				effectiveKey = options?.key || effectiveKeys[effectiveActiveKid]
				effectiveKid = effectiveActiveKid
			} else if (!options?.key) {
				throw new Error(`[${this.constructor.name}] Active kid '${effectiveActiveKid}' not found in keyring keys.`)
			}
		} else if (effectiveKeys && !effectiveKey) {
			const kids = Object.keys(effectiveKeys)
			if (kids.length > 0) {
				effectiveKid = kids[0]
				effectiveKey = effectiveKeys[kids[0]]
			}
		}

		if (effectiveKeys || effectiveActiveKid || effectiveKey !== options?.key || effectiveKid !== options?.kid) {
			return {
				...options,
				...(effectiveKeys ? { keys: effectiveKeys } : {}),
				...(effectiveActiveKid ? { activeKid: effectiveActiveKid } : {}),
				...(effectiveKey !== undefined ? { key: effectiveKey } : {}),
				...(effectiveKid !== undefined ? { kid: effectiveKid } : {})
			}
		}

		return options || {}
	}

	/**
	 * Resolves the appropriate decryption key for a specific payload envelope based on its `kid`
	 * and the configured keyring (`keys`, `activeKid`, or fallback `key`).
	 */
	protected _resolveDecryptionKeyForEnvelope(
		payload: any,
		options?: IEncryptionContext
	): TKeyProvider | IKeyPair | undefined {
		const effectiveKeys = options?.keys || this.keys
		const effectiveActiveKid = options?.activeKid || this.activeKid

		if (payload && typeof payload === 'object' && payload.kid && effectiveKeys) {
			if (effectiveKeys[payload.kid]) {
				return effectiveKeys[payload.kid]
			}
		}

		if (effectiveKeys && effectiveActiveKid && effectiveKeys[effectiveActiveKid]) {
			return effectiveKeys[effectiveActiveKid]
		}

		return options?.key || (this as any).privateKey || (this as any).recipientPrivateKey || this.defaultKey
	}

	/**
	 * Handles a per-field or per-payload decryption error according to configured options:
	 * - Invokes onDecryptError callback if provided
	 * - Attaches error metadata (__decryptErrors) to the record object
	 * - Returns fallback cell placeholder ('[⚠ Decryption Error]') or rethrows
	 */
	protected _handleDecryptError(
		err: Error,
		record: any,
		field: string,
		value: any,
		index: number | undefined,
		options?: IEncryptionContext
	): any {
		if (record && typeof record === 'object' && record !== value) {
			record.__decryptErrors = {
				...(record.__decryptErrors || {}),
				[field || '__payload']: err
			}
		}

		if (options?.onDecryptError === false || options?.onDecryptError === undefined) {
			throw err
		}

		if (typeof options.onDecryptError === 'function') {
			return options.onDecryptError({
				record,
				field,
				value,
				error: err,
				index
			})
		}

		if (typeof options.onDecryptError === 'string') {
			return options.onDecryptError
		}

		if (options.onDecryptError === true) {
			return '[⚠ Decryption Error]'
		}

		throw err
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
	 * Encrypts a single scalar value with contextual AAD binding into an IEncryptedPayload envelope.
	 * Binds recordId, fieldName, and sibling aadFields deterministically to protect against ciphertext swapping.
	 *
	 * @param value - Scalar value (string, number, boolean, object) to encrypt.
	 * @param context - Field encryption context with recordId, fieldName, and optional sibling aadFields.
	 */
	async encryptField(value: any, context?: IFieldEncryptionContext): Promise<IEncryptedPayload> {
		if (value === undefined || value === null) return value as any
		if (this.isEncrypted(value)) return value

		const field = context?.fieldName || 'field'
		const dummyData: any = {}
		if (context?.recordId !== undefined) {
			dummyData.id = context.recordId
		}

		const { aadFields, ...restContext } = context || {}
		let boundOptions: IEncryptionContext = { ...restContext }
		if (aadFields) {
			if (!Array.isArray(aadFields) && typeof aadFields === 'object') {
				Object.assign(dummyData, aadFields)
				boundOptions.aadFields = Object.keys(aadFields)
			} else if (Array.isArray(aadFields)) {
				boundOptions.aadFields = aadFields
				if ((context as any)?.record) {
					Object.assign(dummyData, (context as any).record)
				}
			}
		}

		const resolvedOptions = this._bindFieldAad(dummyData, field, boundOptions)
		return this.encryptValue(value, resolvedOptions)
	}

	/**
	 * Decrypts a single IEncryptedPayload envelope back into its scalar plaintext value using contextual AAD.
	 * Validates recordId, fieldName, and sibling aadFields integrity.
	 *
	 * @param envelope - The IEncryptedPayload envelope to decrypt.
	 * @param context - Field encryption context matching the encryption parameters.
	 */
	async decryptField(envelope: IEncryptedPayload, context?: IFieldEncryptionContext): Promise<any> {
		if (!this.isEncrypted(envelope)) return envelope

		const field = context?.fieldName || 'field'
		const dummyData: any = {}
		if (context?.recordId !== undefined) {
			dummyData.id = context.recordId
		}

		const { aadFields, ...restContext } = context || {}
		let boundOptions: IEncryptionContext = { ...restContext }
		if (aadFields) {
			if (!Array.isArray(aadFields) && typeof aadFields === 'object') {
				Object.assign(dummyData, aadFields)
				boundOptions.aadFields = Object.keys(aadFields)
			} else if (Array.isArray(aadFields)) {
				boundOptions.aadFields = aadFields
				if ((context as any)?.record) {
					Object.assign(dummyData, (context as any).record)
				}
			}
		}

		const resolvedOptions = this._bindFieldAad(dummyData, field, boundOptions)
		return this.decryptValue(envelope, resolvedOptions)
	}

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

		options = this._resolveOutboundKeyringOptions(options)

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
	 * - If payload is an encrypted envelope: validates metadata and decrypts directly via decryptValue.
	 * - If payload is an array of objects: decrypts each row (batched with local memoization).
	 * - If payload is an object: decrypts any encrypted value cells across fields.
	 * In strict mode:
	 * - Unencrypted plaintext in configured `fields` triggers a decryption error.
	 * - Envelopes are validated against `allowedAlgorithms` and `allowedKids`.
	 * - Errors are routed through `onDecryptError` or populated into `__decryptErrors`.
	 */
	async decrypt(payload: any, options?: IEncryptionContext): Promise<any> {
		if (payload === undefined || payload === null) return payload
		options = attachSaltDerivationBudget(options, this.maxSaltDerivations)

		// 1. Single encrypted envelope
		if (this.isEncrypted(payload)) {
			const envelopeKey = this._resolveDecryptionKeyForEnvelope(payload, options)
			const envelopeOptions = envelopeKey !== options?.key ? { ...options, key: envelopeKey } : options
			const metaErr = this._validateEnvelopeMetadata(payload, envelopeOptions)
			if (metaErr) {
				return this._handleDecryptError(metaErr, payload, '', payload, undefined, envelopeOptions)
			}
			try {
				return await this.decryptValue(payload, envelopeOptions)
			} catch (err: any) {
				return this._handleDecryptError(err, payload, '', payload, undefined, envelopeOptions)
			}
		}

		// 2. Array of items (e.g. table rows)
		if (Array.isArray(payload)) {
			if (payload.length === 0) return payload

			// Local memoization map scoped strictly to this operation (prevents cross-tenant leaks while deduplicating identical envelopes)
			const localMemo = new Map<string, Promise<any>>()

			const decryptRow = async (item: any, rowIndex?: number) => {
				if (!item) return item
				if (this.isEncrypted(item)) {
					const envelopeKey = this._resolveDecryptionKeyForEnvelope(item, options)
					const envelopeOptions = envelopeKey !== options?.key ? { ...options, key: envelopeKey } : options
					const metaErr = this._validateEnvelopeMetadata(item, envelopeOptions)
					if (metaErr) {
						return this._handleDecryptError(metaErr, item, '', item, rowIndex, envelopeOptions)
					}
					const ct = item.ciphertext
					const iv = item.iv || ''
					const aadPart = options?.aad ? (typeof options.aad === 'string' ? options.aad : '') : ''
					const memoKey = `${ct}:${iv}:${aadPart}:${item.kid || ''}`
					try {
						if (!localMemo.has(memoKey)) {
							localMemo.set(memoKey, this.decryptValue(item, envelopeOptions))
						}
						return await localMemo.get(memoKey)!
					} catch (err: any) {
						return this._handleDecryptError(err, item, '', item, rowIndex, envelopeOptions)
					}
				}

				if (typeof item === 'object' && !ArrayBuffer.isView(item) && !(item instanceof ArrayBuffer)) {
					const targetKeys = (options?.fields && options.fields.length > 0)
						? options.fields.filter(f => Object.prototype.hasOwnProperty.call(item, f))
						: Object.keys(item)
					const keysToDecrypt = targetKeys.filter(key => this.isEncrypted(item[key]))
					const strictViolationKeys = this._resolveStrictViolationKeys(item, targetKeys, options)

					if (keysToDecrypt.length === 0 && strictViolationKeys.length === 0) {
						return item
					}
					const proto = Object.getPrototypeOf(item)
					const result: Record<string, any> = proto && proto !== Object.prototype
						? Object.assign(Object.create(proto), item)
						: { ...item }

					// Process strict plaintext injection violations
					for (const key of strictViolationKeys) {
						const err = new Error(`[AEncryptionProvider] Strict decryption violation: field '${key}' contains unencrypted plaintext.`)
						const fallbackVal = this._handleDecryptError(err, result, key, item[key], rowIndex, options)
						safeSetProperty(result, key, fallbackVal)
					}

					await Promise.all(
						keysToDecrypt.map(async key => {
							const env = item[key]
							const envelopeKey = this._resolveDecryptionKeyForEnvelope(env, options)
							const baseOptions = envelopeKey !== options?.key ? { ...options, key: envelopeKey } : options
							const boundOptions = this._bindFieldAad(item, key, baseOptions)
							const hasBoundAad = boundOptions.aad !== baseOptions?.aad

							const metaErr = this._validateEnvelopeMetadata(env, boundOptions)
							if (metaErr) {
								const fallbackVal = this._handleDecryptError(metaErr, result, key, env, rowIndex, boundOptions)
								safeSetProperty(result, key, fallbackVal)
								return
							}

							const ct = env.ciphertext
							const iv = env.iv || ''
							const aadPart = boundOptions.aad ? (typeof boundOptions.aad === 'string' ? boundOptions.aad : '') : ''
							const memoKey = `${ct}:${iv}:${aadPart}:${env.kid || ''}`

							try {
								if (!localMemo.has(memoKey)) {
									const decryptPromise = (async () => {
										try {
											return await this.decryptValue(env, boundOptions)
										} catch (err: any) {
											// Backwards compatibility fallback for older envelopes that bound request context into field AAD under BUG-015
											if (!options?.strict && options?.bindRequestContextAad === true && (options?.url || options?.method) && isAuthOrDecryptionError(err)) {
												const legacyReqPart = `|req:${(options.method || 'POST').toUpperCase()}:${options.url || ''}`
												const escapedFieldKey = escapeAadComponent(key)
												const legacyOptions = { ...boundOptions, aad: `${boundOptions.aad}`.replace(`|field:${escapedFieldKey}`, `${legacyReqPart}|field:${escapedFieldKey}`) }
												try {
													return await this.decryptValue(env, legacyOptions)
												} catch {
													// continue to base fallback
												}
											}
											const canFallback = !options?.strict && hasBoundAad && (!options?.aadFields || options.aadFields.length === 0) && typeof options?.aad !== 'function'
											if (canFallback && isAuthOrDecryptionError(err)) {
												return await this.decryptValue(env, baseOptions)
											}
											throw err
										}
									})()
									localMemo.set(memoKey, decryptPromise)
								}

								const decryptedVal = await localMemo.get(memoKey)!
								safeSetProperty(result, key, decryptedVal)
							} catch (err: any) {
								const fallbackVal = this._handleDecryptError(err, result, key, env, rowIndex, boundOptions)
								safeSetProperty(result, key, fallbackVal)
							}
						})
					)
					return result
				}
				return item
			}

			if (payload.length <= 100) {
				return Promise.all(payload.map((item, index) => decryptRow(item, index)))
			}
			const batchSize = 1000
			const results = new Array(payload.length)
			for (let i = 0; i < payload.length; i += batchSize) {
				const end = Math.min(i + batchSize, payload.length)
				const chunk = payload.slice(i, end)
				const chunkRes = await Promise.all(chunk.map((item, localIdx) => decryptRow(item, i + localIdx)))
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
			const strictViolationKeys = this._resolveStrictViolationKeys(payload, targetKeys, options)

			if (keysToDecrypt.length === 0 && strictViolationKeys.length === 0) {
				return payload
			}
			const proto = Object.getPrototypeOf(payload)
			const result: Record<string, any> = proto && proto !== Object.prototype
				? Object.assign(Object.create(proto), payload)
				: { ...payload }

			// Process strict plaintext injection violations
			for (const key of strictViolationKeys) {
				const err = new Error(`[AEncryptionProvider] Strict decryption violation: field '${key}' contains unencrypted plaintext.`)
				const fallbackVal = this._handleDecryptError(err, result, key, payload[key], undefined, options)
				safeSetProperty(result, key, fallbackVal)
			}

			await Promise.all(
				keysToDecrypt.map(async key => {
					const env = payload[key]
					const envelopeKey = this._resolveDecryptionKeyForEnvelope(env, options)
					const baseOptions = envelopeKey !== options?.key ? { ...options, key: envelopeKey } : options
					const boundOptions = this._bindFieldAad(payload, key, baseOptions)
					const hasBoundAad = boundOptions.aad !== baseOptions?.aad

					const metaErr = this._validateEnvelopeMetadata(env, boundOptions)
					if (metaErr) {
						const fallbackVal = this._handleDecryptError(metaErr, result, key, env, undefined, boundOptions)
						safeSetProperty(result, key, fallbackVal)
						return
					}

					try {
						let decryptedVal: any
						try {
							decryptedVal = await this.decryptValue(env, boundOptions)
						} catch (err: any) {
							// Backwards compatibility fallback for older envelopes that bound request context into field AAD under BUG-015
							if (!options?.strict && options?.bindRequestContextAad === true && (options?.url || options?.method) && isAuthOrDecryptionError(err)) {
								const legacyReqPart = `|req:${(options.method || 'POST').toUpperCase()}:${options.url || ''}`
								const escapedFieldKey = escapeAadComponent(key)
								const legacyOptions = { ...boundOptions, aad: `${boundOptions.aad}`.replace(`|field:${escapedFieldKey}`, `${legacyReqPart}|field:${escapedFieldKey}`) }
								try {
									decryptedVal = await this.decryptValue(env, legacyOptions)
								} catch {
									// continue to base fallback
								}
							}
							if (!decryptedVal) {
								const canFallback = !options?.strict && hasBoundAad && (!options?.aadFields || options.aadFields.length === 0) && typeof options?.aad !== 'function'
								if (canFallback && isAuthOrDecryptionError(err)) {
									decryptedVal = await this.decryptValue(env, baseOptions)
								} else {
									throw err
								}
							}
						}
						safeSetProperty(result, key, decryptedVal)
					} catch (err: any) {
						const fallbackVal = this._handleDecryptError(err, result, key, env, undefined, boundOptions)
						safeSetProperty(result, key, fallbackVal)
					}
				})
			)
			return result
		}

		return payload
	}
}

export function normalizeUrl(rawUrl?: string): string {
	return AEncryptionProvider.normalizeUrl(rawUrl)
}

